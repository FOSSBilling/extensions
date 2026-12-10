import type { APIContext } from 'astro';
import { beforeEach, describe, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({
  guard: vi.fn(),
  getMyExtension: vi.fn(),
  getRevision: vi.fn(),
  getPackage: vi.fn(),
  updateExtension: vi.fn(),
  replacePendingRevision: vi.fn(),
  setFlash: vi.fn(),
}));
vi.mock('@/lib/auth-guard', () => ({ requireUser: mocks.guard }));
vi.mock('@/lib/flash', () => ({ setFlash: mocks.setFlash }));
vi.mock('@/lib/api/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api/client')>()),
  createApiClient: () => mocks,
}));
import { POST } from '@/pages/extension/[id]/draft';
import { sha256Hex } from '@/lib/hash';
import { editableContent, reconstructionContent } from '@/lib/extension-draft';
import { ApiRequestError, type ExtensionUpdate } from '@/lib/api/client';
const publishedRevisionId = '12345678-1234-4234-8234-123456789abc';
const base: ExtensionUpdate = {
  manifest_version: 1,
  author: { name: 'Author' },
  requires: { fossbilling: '>=0.7.0', php: '>=8.3' },
  type: 'module',
  name: 'Original',
  description: 'Original description',
  homepage_url: 'https://example.test',
  readme: '# Original',
  license: 'MIT',
  source: { type: 'github', repo: 'example/original' },
  releases: [
    {
      tag: '1.0.0',
      date: '2026-01-01',
      download_url: 'https://example.test/1.zip',
      requires: { fossbilling: '>=0.7.0', php: '>=8.3' },
    },
  ],
  version: '1.0.0',
  download_url: 'https://example.test/1.zip',
};
async function context(
  overrides: Record<string, unknown> = {},
  baseline = base,
) {
  const body = new FormData();
  body.set(
    'draft',
    JSON.stringify({
      baselineHash: await sha256Hex(JSON.stringify(editableContent(baseline))),
      sections: { readme: { readme: '# Changed' } },
      ...overrides,
    }),
  );
  return {
    params: { id: 'example' },
    locals: { env: { sessionSecret: 'test' } },
    request: new Request('https://example.test/extension/example/draft', {
      method: 'POST',
      body,
    }),
  } as unknown as APIContext;
}
beforeEach(() => {
  vi.clearAllMocks();
  mocks.guard.mockResolvedValue({ sub: 'owner' });
  mocks.getMyExtension.mockResolvedValue({
    published_revision_id: publishedRevisionId,
    published: base,
    pending_revision: null,
  });
  mocks.updateExtension.mockResolvedValue({ status: 'published' });
  mocks.replacePendingRevision.mockResolvedValue({ status: 'pending' });
});
describe('draft submission', () => {
  it.each([publishedRevisionId, null])(
    'submits merged content with publication token %s',
    async (token) => {
      mocks.getMyExtension.mockResolvedValueOnce({
        published_revision_id: token,
        published: base,
        pending_revision: null,
      });
      const response = await POST(await context());
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({
        success: true,
      });
      expect(mocks.getMyExtension).toHaveBeenCalledExactlyOnceWith('example');
      expect(mocks.updateExtension).toHaveBeenCalledWith(
        'example',
        {
          ...base,
          readme: '# Changed',
        },
        token,
      );
    },
  );
  it('rejects a README change when the baseline changed before the initial read', async () => {
    mocks.getMyExtension.mockResolvedValueOnce({
      published_revision_id: publishedRevisionId,
      published: { ...base, description: 'Another edit' },
      pending_revision: null,
    });
    const response = await POST(await context());
    expect(response.status).toBe(409);
    expect(mocks.updateExtension).not.toHaveBeenCalled();
  });
  it('authorizes before reading any extension content', async () => {
    mocks.guard.mockResolvedValue(new Response(null, { status: 302 }));
    expect((await POST(await context())).status).toBe(302);
    expect(mocks.getMyExtension).not.toHaveBeenCalled();
  });
  it('keeps API ownership enforcement active', async () => {
    mocks.getMyExtension.mockRejectedValue(
      new ApiRequestError(403, 'FORBIDDEN', 'Forbidden'),
    );
    expect((await POST(await context())).status).toBe(403);
    expect(mocks.updateExtension).not.toHaveBeenCalled();
  });
  it('rejects stale baselines and pending submissions without writing', async () => {
    expect((await POST(await context({ baselineHash: 'old' }))).status).toBe(
      409,
    );
    mocks.getMyExtension.mockResolvedValue({
      published_revision_id: publishedRevisionId,
      published: base,
      pending_revision: { id: 'pending' },
    });
    expect((await POST(await context())).status).toBe(409);
    expect(mocks.updateExtension).not.toHaveBeenCalled();
  });
  it('publishes changes based on the pending content', async () => {
    mocks.replacePendingRevision.mockResolvedValueOnce({ status: 'published' });
    mocks.getMyExtension.mockResolvedValue({
      published_revision_id: publishedRevisionId,
      published: { ...base, readme: '# Published' },
      pending_revision: { id: 'pending', content: base },
    });
    const response = await POST(
      await context({ pendingRevisionId: 'pending' }),
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      success: true,
    });
    expect(mocks.replacePendingRevision).toHaveBeenCalledWith(
      'example',
      'pending',
      { ...base, readme: '# Changed' },
      publishedRevisionId,
    );
    expect(mocks.updateExtension).not.toHaveBeenCalled();
    expect(mocks.getMyExtension).toHaveBeenCalledExactlyOnceWith('example');
  });
  it('edits the first pending submission before anything is published', async () => {
    mocks.getMyExtension.mockResolvedValue({
      published_revision_id: null,
      published: null,
      pending_revision: { id: 'pending', content: base },
    });
    expect(
      (await POST(await context({ pendingRevisionId: 'pending' }))).status,
    ).toBe(200);
    expect(mocks.replacePendingRevision).toHaveBeenCalled();
    expect(mocks.getMyExtension).toHaveBeenCalledTimes(2);
  });
  it.each(['reviewed', 'replaced'])(
    'rechecks never-published content when the initial submission is %s',
    async (change) => {
      mocks.getMyExtension.mockResolvedValueOnce({
        published_revision_id: null,
        published: null,
        pending_revision: { id: 'pending', content: base },
      });
      mocks.getMyExtension.mockResolvedValueOnce({
        published_revision_id:
          change === 'reviewed' ? 'published-revision' : null,
        published: change === 'reviewed' ? base : null,
        pending_revision:
          change === 'reviewed' ? null : { id: 'replacement', content: base },
      });
      const response = await POST(
        await context({ pendingRevisionId: 'pending' }),
      );
      expect(response.status).toBe(409);
      expect(mocks.getMyExtension).toHaveBeenCalledTimes(2);
      expect(mocks.replacePendingRevision).not.toHaveBeenCalled();
      expect(mocks.updateExtension).not.toHaveBeenCalled();
      expect(mocks.setFlash).not.toHaveBeenCalled();
    },
  );
  it('keeps stale pending drafts after a review or replacement', async () => {
    expect(
      (await POST(await context({ pendingRevisionId: 'pending' }))).status,
    ).toBe(409);
    mocks.getMyExtension.mockResolvedValue({
      published_revision_id: publishedRevisionId,
      published: base,
      pending_revision: { id: 'new-pending', content: base },
    });
    expect(
      (await POST(await context({ pendingRevisionId: 'pending' }))).status,
    ).toBe(409);
    expect(mocks.updateExtension).not.toHaveBeenCalled();
    expect(mocks.replacePendingRevision).not.toHaveBeenCalled();
  });
  it('handles a concurrent API review without falling back to a fresh submission', async () => {
    mocks.getMyExtension.mockResolvedValue({
      published_revision_id: publishedRevisionId,
      published: base,
      pending_revision: { id: 'pending', content: base },
    });
    mocks.replacePendingRevision.mockRejectedValueOnce(
      new ApiRequestError(409, 'CONFLICT', 'The submission was reviewed'),
    );
    expect(
      (await POST(await context({ pendingRevisionId: 'pending' }))).status,
    ).toBe(409);
    expect(mocks.updateExtension).not.toHaveBeenCalled();
    expect(mocks.setFlash).not.toHaveBeenCalled();
  });
  it('uses the previous rejected submission when nothing was published', async () => {
    mocks.getMyExtension.mockResolvedValue({
      published_revision_id: null,
      published: null,
      last_review: { revision_id: 'rejected' },
    });
    mocks.getRevision.mockResolvedValue({ content: base });
    expect((await POST(await context())).status).toBe(200);
    expect(mocks.getRevision).toHaveBeenCalledWith('example', 'rejected');
    expect(mocks.updateExtension).toHaveBeenCalledWith(
      'example',
      {
        ...base,
        readme: '# Changed',
      },
      null,
    );
  });
  it('rebuilds a rejected submission after its content has been compacted', async () => {
    const rebuilt = reconstructionContent(null);
    const restored = {
      ...base,
      readme: '# Changed',
      releases: [
        {
          ...base.releases[0],
          artifact_id: '11111111-1111-4111-8111-111111111111',
          sha256: 'a'.repeat(64),
        },
      ],
    };
    mocks.getMyExtension.mockResolvedValue({
      published_revision_id: null,
      published: null,
      pending_revision: null,
      last_review: { revision_id: 'rejected' },
    });
    mocks.getRevision.mockResolvedValue({ content: null });
    mocks.getPackage.mockResolvedValue({
      manifest: { ...restored, id: 'example' },
    });
    const response = await POST(
      await context(
        {
          sections: {
            listing: {
              name: base.name,
              description: base.description,
              type: base.type,
              homepage_url: base.homepage_url,
              author_name: base.author.name,
              source_url: 'https://github.com/example/original',
              license_spdx_id: base.license,
            },
            readme: { readme: '# Changed' },
          },
          releases: restored.releases,
        },
        rebuilt,
      ),
    );
    expect(response.status).toBe(200);
    expect(mocks.updateExtension).toHaveBeenCalledWith(
      'example',
      restored,
      null,
    );
  });
  it('rejects empty changes and malformed section edits', async () => {
    expect((await POST(await context({ sections: {} }))).status).toBe(422);
    expect(
      (await POST(await context({ sections: { readme: { readme: '' } } })))
        .status,
    ).toBe(422);
    expect(mocks.updateExtension).not.toHaveBeenCalled();
  });
  it('returns a recoverable failure when the API is unavailable', async () => {
    mocks.updateExtension.mockRejectedValue(new Error('offline'));
    const response = await POST(await context());
    expect(response.status).toBe(503);
    expect(await response.text()).toContain('draft has been kept');
  });
});

it('updates selected manifest metadata from a replacement ZIP and preserves the listing description', async () => {
  const release = {
    ...base.releases[0],
    artifact_id: '11111111-1111-4111-8111-111111111111',
    sha256: 'a'.repeat(64),
  };
  const managed = { ...base, releases: [release] };
  const replacement = {
    ...release,
    artifact_id: '22222222-2222-4222-8222-222222222222',
    sha256: 'b'.repeat(64),
    download_url:
      'http://localhost:8789/extensions/v2/packages/22222222-2222-4222-8222-222222222222/download',
    requires: {
      fossbilling: ' >=0.9.0 ',
      modules: { branding: '^1.2 ||\n^2.0' },
    },
  };
  mocks.getMyExtension.mockResolvedValue({
    published_revision_id: null,
    published: null,
    pending_revision: { id: 'pending', content: managed },
  });
  mocks.getPackage.mockResolvedValue({
    manifest: {
      id: 'example',
      manifest_version: 1,
      type: managed.type,
      name: 'Manifest Name',
      description: 'Manifest Description',
      homepage_url: managed.homepage_url,
      author: managed.author,
      license: managed.license,
      version: replacement.tag,
      requires: replacement.requires,
    },
  });
  const response = await POST(
    await context(
      {
        pendingRevisionId: 'pending',
        sections: {
          listing: {
            description: 'Directory Description',
            source_url: 'https://github.com/example/original',
          },
        },
        releases: [replacement],
      },
      managed,
    ),
  );
  expect(response.status).toBe(200);
  expect(mocks.getPackage).toHaveBeenCalledExactlyOnceWith(
    replacement.artifact_id,
  );
  expect(mocks.replacePendingRevision).toHaveBeenCalledWith(
    'example',
    'pending',
    expect.objectContaining({
      name: 'Manifest Name',
      description: 'Directory Description',
      requires: replacement.requires,
      download_url: replacement.download_url,
      releases: [replacement],
    }),
    null,
  );
});

it('keeps the pending revision when the replacement package is unavailable', async () => {
  const replacement = {
    ...base.releases[0],
    artifact_id: '22222222-2222-4222-8222-222222222222',
    sha256: 'b'.repeat(64),
  };
  mocks.getMyExtension.mockResolvedValue({
    published_revision_id: null,
    published: null,
    pending_revision: { id: 'pending', content: base },
  });
  mocks.getPackage.mockRejectedValueOnce(
    new ApiRequestError(404, 'not_found', 'Package not found'),
  );
  const response = await POST(
    await context({ pendingRevisionId: 'pending', releases: [replacement] }),
  );
  expect(response.status).toBe(404);
  expect(await response.json()).toEqual({ error: 'Package not found' });
  expect(mocks.replacePendingRevision).not.toHaveBeenCalled();
  expect(mocks.updateExtension).not.toHaveBeenCalled();
});

it('updates only the directory description without fetching the release package', async () => {
  const managed = {
    ...base,
    releases: [
      {
        ...base.releases[0],
        artifact_id: '11111111-1111-4111-8111-111111111111',
        sha256: 'a'.repeat(64),
      },
    ],
  };
  mocks.getMyExtension.mockResolvedValue({
    published_revision_id: publishedRevisionId,
    published: managed,
    pending_revision: null,
  });
  const response = await POST(
    await context(
      {
        sections: {
          listing: {
            description: 'Updated',
            source_url: 'https://github.com/example/original',
          },
        },
      },
      managed,
    ),
  );
  expect(response.status).toBe(200);
  expect(mocks.getPackage).not.toHaveBeenCalled();
  expect(mocks.updateExtension).toHaveBeenCalledWith(
    'example',
    {
      ...managed,
      description: 'Updated',
    },
    publishedRevisionId,
  );
});

it('keeps the captured publication token when an accepted update is rejected as stale', async () => {
  const token = publishedRevisionId;
  mocks.getMyExtension.mockResolvedValueOnce({
    published: base,
    pending_revision: null,
    published_revision_id: token,
  });
  mocks.updateExtension.mockRejectedValueOnce(
    new ApiRequestError(412, 'PRECONDITION_FAILED', 'Reload and rebuild.'),
  );
  const response = await POST(await context());
  expect(response.status).toBe(412);
  expect(mocks.getMyExtension).toHaveBeenCalledExactlyOnceWith('example');
  expect(mocks.updateExtension).toHaveBeenCalledExactlyOnceWith(
    'example',
    { ...base, readme: '# Changed' },
    token,
  );
  expect(mocks.setFlash).not.toHaveBeenCalled();
});
it('reports an accepted delisted save without promising public visibility', async () => {
  mocks.getMyExtension.mockResolvedValue({
    published: base,
    pending_revision: null,
    published_revision_id: publishedRevisionId,
    delisted: { reason: 'Investigation', at: '2026-01-01' },
  });
  expect((await POST(await context())).status).toBe(200);
  expect(mocks.setFlash.mock.calls[0][2].title).toBe('Changes Saved.');
});
