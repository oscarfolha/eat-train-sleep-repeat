module.exports = function (api) {
  api.cache(true);
  return {
    presets: ['babel-preset-expo'],
    // Drizzle migrations are shipped as .sql files and inlined at build time.
    plugins: [['inline-import', { extensions: ['.sql'] }]],
  };
};
