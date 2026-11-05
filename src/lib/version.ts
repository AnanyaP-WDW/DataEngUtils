const BUILD_SHA = import.meta.env.VITE_BUILD_SHA?.slice(0, 7);

export const VERSION_LABEL = BUILD_SHA
  ? `v${__APP_VERSION__} (${BUILD_SHA})`
  : `v${__APP_VERSION__}`;
