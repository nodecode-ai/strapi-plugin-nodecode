import { PLUGIN_ID } from './pluginId';
import { pluginPermissions } from './permissions';
import { PluginIcon } from './components/PluginIcon';
import { NodecodeEditViewPanel } from './components/EditViewPanel';

export default {
  register(app: any) {
    app.addMenuLink({
      to: `plugins/${PLUGIN_ID}`,
      icon: PluginIcon,
      intlLabel: {
        id: `${PLUGIN_ID}.menu.label`,
        defaultMessage: 'Nodecode AI',
      },
      Component: () => import('./pages/WorkbenchPage'),
      permissions: pluginPermissions.use,
    });

    app.addSettingsLink(
      {
        id: PLUGIN_ID,
        intlLabel: {
          id: `${PLUGIN_ID}.settings.section`,
          defaultMessage: 'Nodecode Cyber AI',
        },
      },
      [
        {
          id: `${PLUGIN_ID}-settings`,
          to: PLUGIN_ID,
          intlLabel: {
            id: `${PLUGIN_ID}.settings.general`,
            defaultMessage: 'Configuration',
          },
          Component: () => import('./pages/SettingsPage'),
          permissions: pluginPermissions.settings,
        },
      ]
    );

    app.registerPlugin({
      id: PLUGIN_ID,
      name: 'Nodecode Cyber AI',
    });
  },

  bootstrap(app: any) {
    const cm = app.getPlugin('content-manager');
    if (cm?.apis?.addEditViewSidePanel) {
      cm.apis.addEditViewSidePanel([NodecodeEditViewPanel]);
    }
  },

  async registerTrads({ locales }: { locales: string[] }) {
    const importedTrads = await Promise.all(
      locales.map(async (locale) => {
        if (locale !== 'en') {
          return { data: {}, locale };
        }
        try {
          const { default: data } = await import('./translations/en.json');
          const prefixed: Record<string, string> = {};
          for (const [k, v] of Object.entries(data)) {
            prefixed[`${PLUGIN_ID}.${k}`] = v;
          }
          return { data: prefixed, locale };
        } catch {
          return { data: {}, locale };
        }
      })
    );
    return importedTrads;
  },
};

export { extractDocumentText } from './utils/documentText';
