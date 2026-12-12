import 'basecoat-css/basecoat';
import 'basecoat-css/popover';
import satisfies from 'semver/functions/satisfies.js';
import valid from 'semver/functions/valid.js';

const browser = document.querySelector('[data-directory-browser]');
const form = browser?.querySelector('form[role="search"]');
const search = form?.querySelector<HTMLInputElement>('input[name="q"]');
const type = form?.querySelector('select');
const clear = browser?.querySelector<HTMLButtonElement>('[data-clear]');
const filterToggle = browser?.querySelector<HTMLButtonElement>(
  '[data-filter-toggle]',
);
const advancedForm = browser?.querySelector<HTMLFormElement>(
  '[data-advanced-form]',
);
const versionInput = advancedForm?.querySelector<HTMLInputElement>(
  'input[name="fossbilling"]',
);
const licenseInput = advancedForm?.querySelector('select');
const approvedInput = advancedForm?.querySelector<HTMLInputElement>(
  'input[name="approved"]',
);
const count = browser?.querySelector('[data-count]');
const empty = browser?.querySelector<HTMLElement>('[data-empty]');
const list = browser?.querySelector<HTMLUListElement>('[data-extension-grid]');

if (
  form &&
  search &&
  type &&
  filterToggle &&
  advancedForm &&
  licenseInput &&
  count &&
  empty &&
  list
) {
  const entries = [...list.querySelectorAll('li')].map((row) => {
    const name = (row.dataset.name ?? '').toLowerCase();
    const identifier = (row.dataset.identifier ?? '').toLowerCase();
    const text =
      `${name} ${identifier} ${row.dataset.search ?? ''}`.toLowerCase();
    return {
      row,
      name,
      identifier,
      text,
      type: row.dataset.type,
      requirement: row.dataset.fossbilling,
      license: row.dataset.license,
      approved: row.hasAttribute('data-approved'),
    };
  });

  const params = new URLSearchParams(location.search);
  search.value = params.get('q') ?? '';
  const initialType = params.get('type');
  if ([...type.options].some((option) => option.value === initialType)) {
    type.value = initialType ?? '';
  }
  const initialLicense = params.get('license');
  if (
    [...licenseInput.options].some((option) => option.value === initialLicense)
  ) {
    licenseInput.value = initialLicense ?? '';
  }
  const advanced = {
    version: versionInput ? (valid(params.get('fossbilling') ?? '') ?? '') : '',
    license: licenseInput.value,
    approved: Boolean(approvedInput && params.get('approved') === '1'),
  };
  if (versionInput) versionInput.value = advanced.version;
  if (approvedInput) approvedInput.checked = advanced.approved;

  const update = () => {
    const query = search.value.trim().toLowerCase();
    const terms = query ? query.split(/\s+/) : [];
    const activeType = type.value;
    const matches = entries.filter(
      (entry) =>
        (!activeType || entry.type === activeType) &&
        (!advanced.approved || entry.approved) &&
        (!advanced.license || entry.license === advanced.license) &&
        (!advanced.version ||
          (entry.requirement &&
            satisfies(advanced.version, entry.requirement))) &&
        terms.every((term) => entry.text.includes(term)),
    );

    if (query) {
      const rank = (entry: (typeof entries)[number]) => {
        if (entry.name === query || entry.identifier === query) return 0;
        return entry.name.startsWith(query) ? 1 : 2;
      };
      matches.sort((a, b) => rank(a) - rank(b));
    }

    const visible = new Set(matches);
    for (const entry of entries) entry.row.hidden = !visible.has(entry);
    for (const { row } of matches) list.appendChild(row);

    count.textContent = `${matches.length} ${matches.length === 1 ? 'extension' : 'extensions'}`;
    empty.hidden = matches.length > 0;
    list.hidden = matches.length === 0;
    const advancedCount =
      Number(Boolean(advanced.version)) +
      Number(Boolean(advanced.license)) +
      Number(advanced.approved) +
      Number(Boolean(params.get('developer_identifier')));
    const filterLabel = advancedCount
      ? `Advanced Filters (${advancedCount} Active)`
      : 'Advanced Filters';
    filterToggle.toggleAttribute('data-active', advancedCount > 0);
    filterToggle.setAttribute('aria-label', filterLabel);
    filterToggle.dataset.tooltip = filterLabel;

    const url = new URL(location.href);
    const filters = {
      q: search.value.trim(),
      type: activeType,
      fossbilling: advanced.version,
      license: advanced.license,
      approved: advanced.approved ? '1' : '',
    };
    for (const [key, value] of Object.entries(filters)) {
      if (value) url.searchParams.set(key, value);
      else url.searchParams.delete(key);
    }
    if (url.href !== location.href) {
      history.replaceState(history.state, '', url);
    }
  };

  const closeAdvancedFilters = () => {
    if (filterToggle.getAttribute('aria-expanded') === 'true') {
      filterToggle.click();
    }
  };

  form.addEventListener('submit', (event) => event.preventDefault());
  search.addEventListener('input', update);
  type.addEventListener('change', update);
  versionInput?.addEventListener('input', () => {
    versionInput.setCustomValidity('');
  });
  advancedForm.addEventListener('submit', (event) => {
    event.preventDefault();
    const entered = versionInput?.value.trim() ?? '';
    const version = valid(entered);
    if (versionInput && entered && !version) {
      versionInput.setCustomValidity('Enter a full version, e.g. 0.8.9.');
      versionInput.reportValidity();
      return;
    }

    advanced.version = version ?? '';
    advanced.license = licenseInput.value;
    advanced.approved = Boolean(approvedInput?.checked);
    if (versionInput) versionInput.value = advanced.version;
    update();
    closeAdvancedFilters();
  });
  clear?.addEventListener('click', () => {
    search.value = '';
    type.value = '';
    advanced.version = '';
    advanced.license = '';
    advanced.approved = false;
    advancedForm.reset();
    versionInput?.setCustomValidity('');
    update();
    closeAdvancedFilters();
    search.focus();
  });
  update();
}
