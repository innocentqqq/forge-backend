(function () {
  const PAGE_THEME_KEY = 'forge-ui-ref-page-theme';
  const COMPARE_KEY = 'forge-ui-ref-compare-mode';

  function applyPageTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    document.querySelectorAll('[data-page-theme]').forEach((btn) => {
      btn.classList.toggle('active', btn.getAttribute('data-page-theme') === theme);
    });
    try { localStorage.setItem(PAGE_THEME_KEY, theme); } catch (_) {}
  }

  function applyCompareMode(mode) {
    document.querySelectorAll('.comparison-grid').forEach((grid) => {
      grid.classList.remove('mode-light-only', 'mode-dark-only');
      if (mode === 'light') grid.classList.add('mode-light-only');
      if (mode === 'dark') grid.classList.add('mode-dark-only');
    });
    document.querySelectorAll('[data-compare-mode]').forEach((btn) => {
      btn.classList.toggle('active', btn.getAttribute('data-compare-mode') === mode);
    });
    try { localStorage.setItem(COMPARE_KEY, mode); } catch (_) {}
  }

  document.addEventListener('DOMContentLoaded', () => {
    let savedPage = 'light';
    let savedCompare = 'split';
    try {
      savedPage = localStorage.getItem(PAGE_THEME_KEY) || 'light';
      savedCompare = localStorage.getItem(COMPARE_KEY) || 'split';
    } catch (_) {}

    applyPageTheme(savedPage);
    applyCompareMode(savedCompare);

    document.querySelectorAll('[data-page-theme]').forEach((btn) => {
      btn.addEventListener('click', () => {
        applyPageTheme(btn.getAttribute('data-page-theme'));
      });
    });

    document.querySelectorAll('[data-compare-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        applyCompareMode(btn.getAttribute('data-compare-mode'));
      });
    });
  });
})();
