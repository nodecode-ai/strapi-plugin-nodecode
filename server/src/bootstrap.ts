export const RBAC_ACTIONS = [
  {
    section: 'plugins',
    displayName: 'Read settings',
    uid: 'read',
    pluginName: 'nodecode',
  },
  {
    section: 'plugins',
    displayName: 'Run AI actions',
    uid: 'use',
    pluginName: 'nodecode',
  },
  {
    section: 'plugins',
    displayName: 'Manage settings',
    uid: 'settings',
    pluginName: 'nodecode',
  },
];

const bootstrap = async ({ strapi }: { strapi: any }) => {
  const actionProvider = strapi?.admin?.services?.permission?.actionProvider;
  if (actionProvider && typeof actionProvider.registerMany === 'function') {
    await actionProvider.registerMany(RBAC_ACTIONS);
  }
};

export default bootstrap;
