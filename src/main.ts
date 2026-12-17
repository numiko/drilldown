import { Drilldown, type DrilldownOptions } from '../lib/Drilldown';

declare global {
  interface HTMLElement {
    drilldownInstance?: Drilldown;
  }
}

/**
 * This file is used to run the package locally for development and testing purposes.
 */
const menuElement = document.querySelector<HTMLElement>('#menu');
if (!menuElement) {
  throw new Error('Menu element not found');
}

/**
 * Records each callback, with the ids of the menus it was called with, on the menu element,
 * so the Playwright tests can check the order they fired in.
 */
const recordCallback = (name: string) => (currentMenu?: HTMLElement, targetMenu?: HTMLElement) => {
  const entry = currentMenu && targetMenu ? `${name}:${currentMenu.id}>${targetMenu.id}` : name;
  menuElement.dataset.callbacks = `${menuElement.dataset.callbacks ?? ''} ${entry}`.trim();
};

/**
 * Option overrides for the Playwright tests, picked with the test query parameter.
 * e.g. localhost:5173/?test=slow
 */
const slowTweenOptions = { outDuration: 0.5, inDuration: 0.5, heightDuration: 0.5 };
const noAnimationTweenOptions = { outDuration: 0, inDuration: 0, heightDuration: 0 };
const testOptions: Record<string, DrilldownOptions> = {
  slow: {
    childTweenOptions: slowTweenOptions,
    parentTweenOptions: slowTweenOptions
  },
  'no-animation': {
    childTweenOptions: noAnimationTweenOptions,
    parentTweenOptions: noAnimationTweenOptions
  },
  callbacks: {
    onReset: recordCallback('reset'),
    childTweenOptions: { onStart: recordCallback('childStart'), onComplete: recordCallback('childComplete') },
    parentTweenOptions: { onStart: recordCallback('parentStart'), onComplete: recordCallback('parentComplete') }
  }
};

/**
 * Markup changes for the Playwright tests, made before the drilldown starts.
 */
const testMarkup: Record<string, () => void> = {
  // Markup from before data-js-menu-list was added
  'no-menu-list': () => {
    document.querySelectorAll('[data-js-menu-list]').forEach(list => list.removeAttribute('data-js-menu-list'));
  },
  'wrapped-menu-list': () => {
    const wrapper = document.createElement('div');
    menuElement.prepend(wrapper);
    wrapper.append(menuElement.querySelector(':scope > [data-js-menu-list]')!);
  },
  'unmarked-root-list': () => {
    menuElement.querySelector(':scope > [data-js-menu-list]')!.removeAttribute('data-js-menu-list');
  }
};

const testName = new URLSearchParams(window.location.search).get('test') ?? '';
testMarkup[testName]?.();

const options: DrilldownOptions = {
  backSelector: '[data-js-menu-back]',
  nextSelector: '[data-js-menu-next]',
  submenuSelector: '[data-js-menu-container]',
  itemSelector: '[data-js-menu-item]',
  ...testOptions[testName]
};

const menu: Drilldown = new Drilldown(menuElement, options);
menu.init();
menuElement.drilldownInstance = menu;
