(() => {
  const storageKey = 'colorlife.siteTheme';
  const themeProperties = {
    primary: '--site-blue',
    accent: '--site-button-hover',
    background: '--site-background',
    surface: '--site-surface',
    text: '--site-text'
  };
  const defaultTheme = {
    primary: '#3867D6',
    accent: '#E89454',
    background: '#F2F4F8',
    surface: '#FFFFFF',
    text: '#263342'
  };

  function normalizeTheme(theme) {
    if (!theme || typeof theme !== 'object') {
      throw new TypeError('The saved site theme must be an object.');
    }

    return Object.keys(themeProperties).reduce((normalized, key) => {
      const color = theme[key];
      if (typeof color !== 'string' || !/^#[\da-f]{6}$/i.test(color)) {
        throw new TypeError(`The saved site theme has an invalid ${key} color.`);
      }
      normalized[key] = color.toUpperCase();
      return normalized;
    }, {});
  }

  function applyTheme(theme) {
    Object.entries(themeProperties).forEach(([key, property]) => {
      document.documentElement.style.setProperty(property, theme[key]);
    });
    currentTheme = theme;
  }

  function applyStoredTheme(value) {
    if (value === null) {
      applyTheme({ ...defaultTheme });
      return;
    }

    try {
      applyTheme(normalizeTheme(JSON.parse(value)));
    } catch (error) {
      console.error('Unable to load the saved ColorLife theme:', error);
      applyTheme({ ...defaultTheme });
    }
  }

  let currentTheme = { ...defaultTheme };
  try {
    applyStoredTheme(localStorage.getItem(storageKey));
  } catch (error) {
    console.error('Unable to read the saved ColorLife theme:', error);
    applyTheme({ ...defaultTheme });
  }

  window.getSiteTheme = () => ({ ...currentTheme });

  window.setSiteTheme = (theme, { persist = true } = {}) => {
    const normalized = normalizeTheme(theme);
    applyTheme(normalized);

    if (persist) {
      try {
        localStorage.setItem(storageKey, JSON.stringify(normalized));
      } catch (error) {
        console.error('Unable to save the ColorLife theme across pages:', error);
        throw new Error('Could not save these colors across pages. Check browser storage settings.');
      }
    }

    return { ...currentTheme };
  };

  window.resetSiteTheme = () => {
    try {
      localStorage.removeItem(storageKey);
    } catch (error) {
      console.error('Unable to reset the saved ColorLife theme:', error);
      throw new Error('Could not reset the saved theme for other pages.');
    }

    applyTheme({ ...defaultTheme });
    return { ...currentTheme };
  };

  window.addEventListener('storage', event => {
    if (event.key === storageKey) {
      applyStoredTheme(event.newValue);
    }
  });
})();
