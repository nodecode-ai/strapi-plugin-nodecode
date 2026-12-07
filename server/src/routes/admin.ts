export const adminRoutes = {
  type: 'admin',
  routes: [
    {
      method: 'GET',
      path: '/settings',
      handler: 'nodecode.getSettings',
      config: {
        policies: [
          'admin::isAuthenticatedAdmin',
          {
            name: 'admin::hasPermissions',
            config: { actions: ['plugin::nodecode.read'] },
          },
        ],
      },
    },
    {
      method: 'PUT',
      path: '/settings',
      handler: 'nodecode.updateSettings',
      config: {
        policies: [
          'admin::isAuthenticatedAdmin',
          {
            name: 'admin::hasPermissions',
            config: { actions: ['plugin::nodecode.settings'] },
          },
        ],
      },
    },
    {
      method: 'POST',
      path: '/test',
      handler: 'nodecode.testConnection',
      config: {
        policies: [
          'admin::isAuthenticatedAdmin',
          {
            name: 'admin::hasPermissions',
            config: { actions: ['plugin::nodecode.settings'] },
          },
        ],
      },
    },
    {
      method: 'POST',
      path: '/run',
      handler: 'nodecode.runAction',
      config: {
        policies: [
          'admin::isAuthenticatedAdmin',
          {
            name: 'admin::hasPermissions',
            config: { actions: ['plugin::nodecode.use'] },
          },
        ],
      },
    },
  ],
};

export default adminRoutes;
