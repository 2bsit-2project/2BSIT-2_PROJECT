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
    id: 'hr',
    label: 'Human Resources',
    actions: [
      { id: 'job_add', label: 'Add Job' },
      { id: 'job_edit', label: 'Edit Job' },
      { id: 'job_delete', label: 'Delete Job' },
      { id: 'department_add', label: 'Add Department' },
      { id: 'department_edit', label: 'Edit Department' },
      { id: 'department_delete', label: 'Delete Department' },
      { id: 'employee_add', label: 'Add Employee' },
      { id: 'employee_edit', label: 'Edit Employee' },
      { id: 'employee_delete', label: 'Delete Employee' },
      { id: 'jobhistory_view', label: 'View Job History' },
      { id: 'jobhistory_add', label: 'Add Job History' },
      { id: 'jobhistory_edit', label: 'Edit Job History' },
      { id: 'jobhistory_delete', label: 'Delete Job History' }
    ]
  },
  {
    id: 'sales',
    label: 'Sales',
    actions: [
      { id: 'sale_add', label: 'Add Sale' },
      { id: 'sale_edit', label: 'Edit Sale' },
      { id: 'sale_delete', label: 'Delete Sale' },
      { id: 'detail_view', label: 'View Sale Details' },
      { id: 'detail_add', label: 'Add Sale Detail' },
      { id: 'detail_edit', label: 'Edit Sale Detail' },
      { id: 'detail_delete', label: 'Delete Sale Detail' }
    ]
  },
  {
    id: 'reports',
    label: 'Reports',
    actions: [
      { id: 'top_customers', label: 'Top Customers' },
      { id: 'product_master', label: 'Product Master List' },
      { id: 'top_products', label: 'Top Products' },
      { id: 'active_employees', label: 'Active Employees' },
      { id: 'all_employees', label: 'All Employees' },
      { id: 'employee_jobhistory', label: 'Employee Job History' },
      { id: 'top_sales', label: 'Top Sales' }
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
  'prices.delete'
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