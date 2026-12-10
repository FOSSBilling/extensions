export interface BreadcrumbItem {
  label: string;
  href?: string;
}

export const accountBreadcrumb = { label: 'Your Account', href: '/account' };
export const yourExtensionsBreadcrumb = {
  label: 'Your Extensions',
  href: '/account#your-extensions',
};
