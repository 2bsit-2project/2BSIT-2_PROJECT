const PERMISSION_MODULES = [
  {
    id: 'users',
    label: 'User management',
    actions: [
      { id: 'view', label: 'View users' },
      { id: 'create', label: 'Add users' },
      { id: 'edit', label: 'Edit users' },
      { id: 'block', label: 'Block or unblock users' }
    ]
  },
  {
    id: 'accounts',
    label: 'Account approvals',
    actions: [
      { id: 'view', label: 'View account approvals' },
      { id: 'approve', label: 'Approve accounts' },
      { id: 'block', label: 'Block or unblock administrator accounts' }
    ]
  },
  {
    id: 'roles',
    label: 'Role management',
    actions: [
      { id: 'assign_admin', label: 'Assign administrator role' },
      { id: 'remove_admin', label: 'Remove administrator role' }
    ]
  },
  {
    id: 'rights',
    label: 'Rights management',
    actions: [
      { id: 'manage', label: 'Assign action rights' }
    ]
  },
  {
    id: 'customers',
    label: 'Customers',
    actions: [
      { id: 'view', label: 'View customers' },
      { id: 'create', label: 'Add customers' },
      { id: 'edit', label: 'Edit customers' },
      { id: 'delete', label: 'Delete or restore customers' }
    ]
  },
  {
    id: 'products',
    label: 'Products',
    actions: [
      { id: 'view', label: 'View products' },
      { id: 'create', label: 'Add products' },
      { id: 'edit', label: 'Edit products' },
      { id: 'delete', label: 'Delete or restore products' }
    ]
  },
  {
    id: 'prices',
    label: 'Price history',
    actions: [
      { id: 'view', label: 'View price history' },
      { id: 'create', label: 'Add price entries' },
      { id: 'edit', label: 'Edit price entries' },
      { id: 'delete', label: 'Delete price entries' }
    ]
  },
  {
    id: 'departments',
    label: 'Departments',
    actions: [
      { id: 'view', label: 'View departments' },
      { id: 'create', label: 'Add departments' },
      { id: 'edit', label: 'Edit departments' },
      { id: 'delete', label: 'Delete or restore departments' }
    ]
  },
  {
    id: 'jobs',
    label: 'Jobs',
    actions: [
      { id: 'view', label: 'View jobs' },
      { id: 'create', label: 'Add jobs' },
      { id: 'edit', label: 'Edit jobs' },
      { id: 'delete', label: 'Delete or restore jobs' }
    ]
  },
  {
    id: 'employees',
    label: 'Employees',
    actions: [
      { id: 'view', label: 'View employees' },
      { id: 'create', label: 'Add employees' },
      { id: 'edit', label: 'Edit employees' },
      { id: 'delete', label: 'Delete or restore employees' }
    ]
  },
  {
    id: 'job_history',
    label: 'Job history',
    actions: [
      { id: 'view', label: 'View job history' },
      { id: 'create', label: 'Add job history entries' },
      { id: 'edit', label: 'Edit job history entries' },
      { id: 'delete', label: 'Delete job history entries' }
    ]
  },
  {
    id: 'sales',
    label: 'Sales',
    actions: [
      { id: 'view', label: 'View sales' },
      { id: 'create', label: 'Create sales' },
      { id: 'edit', label: 'Edit sales' },
      { id: 'delete', label: 'Delete or restore sales' }
    ]
  },
  {
    id: 'sales_details',
    label: 'Sale details',
    actions: [
      { id: 'view', label: 'View sale details' },
      { id: 'create', label: 'Add sale line items' },
      { id: 'edit', label: 'Edit sale line items' },
      { id: 'delete', label: 'Delete sale line items' }
    ]
  },
  {
    id: 'reports',
    label: 'Reports',
    actions: [
      { id: 'products', label: 'Product Master List' },
      { id: 'active_employees', label: 'Active Employees' },
      { id: 'all_employees', label: 'All Employees' },
      { id: 'employee_job_history', label: 'Employee Job History' },
      { id: 'top_customers', label: 'Top Customers' },
      { id: 'top_products', label: 'Top Products' },
      { id: 'top_sales', label: 'Top Sales' }
    ]
  },
  {
    id: 'audit_logs',
    label: 'Audit logs',
    actions: [
      { id: 'view', label: 'View audit logs' }
    ]
  }
];

const ALL_PERMISSIONS = PERMISSION_MODULES.flatMap((module) =>
  module.actions.map((action) => `${module.id}.${action.id}`)
);

const DEFAULT_ADMIN_PERMISSIONS = [
  'users.view',
  'users.create',
  'users.edit',
  'users.block',
  'rights.manage',
  'customers.view',
  'customers.create',
  'customers.edit',
  'customers.delete',
  'products.view',
  'products.create',
  'products.edit',
  'products.delete',
  'prices.view',
  'prices.create',
  'prices.edit',
  'prices.delete',
  'departments.view',
  'departments.create',
  'departments.edit',
  'departments.delete',
  'jobs.view',
  'jobs.create',
  'jobs.edit',
  'jobs.delete',
  'employees.view',
  'employees.create',
  'employees.edit',
  'employees.delete',
  'job_history.view',
  'job_history.create',
  'job_history.edit',
  'job_history.delete',
  'sales.view',
  'sales.create',
  'sales.edit',
  'sales.delete',
  'sales_details.view',
  'sales_details.create',
  'sales_details.edit',
  'sales_details.delete',
  'reports.products',
  'reports.active_employees',
  'reports.all_employees',
  'reports.employee_job_history',
  'reports.top_customers',
  'reports.top_products',
  'reports.top_sales'
];

const DASHBOARD_MODULES = [
  {
    id: 'users',
    label: 'User management',
    description: 'Create user accounts and manage user details and access.',
    href: '/admin/users',
    requires: ['users.view']
  },
  {
    id: 'accounts',
    label: 'Account approvals',
    description: 'Review pending accounts and manage account access.',
    href: '/superadmin/users#accounts',
    requires: ['accounts.view']
  },
  {
    id: 'roles',
    label: 'Role management',
    description: 'Assign or remove administrator roles.',
    href: '/superadmin/users#roles',
    requires: ['accounts.view'],
    anyOf: ['roles.assign_admin', 'roles.remove_admin']
  },
  {
    id: 'rights',
    label: 'Rights management',
    description: 'Set action-level permissions for administrators.',
    requires: [],
    anyOf: ['rights.manage']
  },
  {
    id: 'customers',
    label: 'Customers',
    description: 'Search, filter, and review customer accounts and payment terms.',
    href: '/customers',
    requires: ['customers.view']
  },
  {
    id: 'products',
    label: 'Products',
    description: 'Search, filter, and review product catalog items and units.',
    href: '/products',
    requires: ['products.view']
  },
  {
    id: 'departments',
    label: 'Departments',
    description: 'View, add, edit, and manage Hope, Inc. departments.',
    href: '/departments',
    requires: ['departments.view']
  },
  {
    id: 'jobs',
    label: 'Jobs',
    description: 'View, add, edit, and manage Hope, Inc. job roles.',
    href: '/jobs',
    requires: ['jobs.view']
  },
  {
    id: 'employees',
    label: 'Employees',
    description: 'Search, filter, and review Hope, Inc. employee records.',
    href: '/employees',
    requires: ['employees.view']
  },
  {
    id: 'sales',
    label: 'Sales',
    description: 'Record sales transactions, manage line items, and track payments.',
    href: '/sales',
    requires: ['sales.view']
  },
  {
    id: 'reports',
    label: 'Reports',
    description: 'Generate operational and sales reports with Print / Save as PDF.',
    href: '/reports',
    requires: [],
    anyOf: [
      'reports.products',
      'reports.active_employees',
      'reports.all_employees',
      'reports.employee_job_history',
      'reports.top_customers',
      'reports.top_products',
      'reports.top_sales'
    ]
  },
  {
    id: 'audit_logs',
    label: 'Audit logs',
    description: 'Inspect superadmin audit trail for additions, edits, deletes, and restores.',
    href: '/audit-logs',
    requires: ['audit_logs.view']
  }
];

function normalizePermissions(permissions) {
  if (!Array.isArray(permissions)) {
    return [];
  }

  return [...new Set(permissions.filter((permission) =>
    typeof permission === 'string' && ALL_PERMISSIONS.includes(permission)
  ))];
}

function getUserPermissions(user) {
  if (!user || user.role === 'user') {
    return [];
  }
  if (user.role === 'superadmin') {
    return [...ALL_PERMISSIONS];
  }
  if (Array.isArray(user.permissions)) {
    return normalizePermissions(user.permissions);
  }
  return [...DEFAULT_ADMIN_PERMISSIONS];
}

function getDashboardModules(user) {
  const permissions = getUserPermissions(user);
  return DASHBOARD_MODULES
    .filter((module) =>
      (module.id !== 'rights'
        ? module.requires.every((permission) => permissions.includes(permission))
        : permissions.includes(user.role === 'admin' ? 'users.view' : 'accounts.view'))
      && (module.id !== 'rights' || permissions.includes('rights.manage'))
      && (!module.anyOf || module.anyOf.some((permission) => permissions.includes(permission)))
    )
    .map((module) => ({
      id: module.id,
      label: module.label,
      description: module.description,
      href: module.id === 'users' && user.role === 'superadmin'
        ? '/superadmin/users#accounts'
        : module.id === 'rights' && user.role === 'admin'
          ? '/admin/users#rights'
          : module.id === 'rights'
            ? '/superadmin/users#rights'
            : module.href,
      actions: PERMISSION_MODULES
        .find((permissionModule) => permissionModule.id === module.id)
        .actions
        .filter((action) => permissions.includes(`${module.id}.${action.id}`))
        .map((action) => action.label)
    }));
}

module.exports = {
  PERMISSION_MODULES,
  ALL_PERMISSIONS,
  DEFAULT_ADMIN_PERMISSIONS,
  DASHBOARD_MODULES,
  normalizePermissions,
  getUserPermissions,
  getDashboardModules
};
