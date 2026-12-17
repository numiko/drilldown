import { test, expect } from '@playwright/test';

const ROOT = 'menu';
const levels = { menu: 0, menu_1: 1, menu_2: 2 };
const markupVariants = [
  { preset: 'no-menu-list', description: 'menus without data-js-menu-list use their first child ul' },
  { preset: 'wrapped-menu-list', description: 'data-js-menu-list can be wrapped in another element' },
  { preset: 'unmarked-root-list', description: 'a menu without data-js-menu-list doesn\'t use a submenu\'s list' },
];

/**
 * Browser-side helper. Used with page.waitForFunction to obtain a JSHandle to the
 * Drilldown instance once it's been attached to the menu.
 * @returns {Drilldown | undefined} The Drilldown instance, or undefined if not yet attached.
 */
const getDrilldownInstance = () => document.getElementById('menu')?.drilldownInstance;

/**
 * Browser-side helper. Whether the root menu is the right height to show all of a menu.
 * The root menu fits its own content when it has no fixed height, and submenus sit over it,
 * so it has to match their height.
 * @param {string} id - The menu id.
 * @returns {boolean}
 */
const isMenuFullHeight = id => {
  const root = document.getElementById('menu');
  if (id === 'menu') {
    return ['', 'auto'].includes(root.style.height);
  }

  const menu = document.getElementById(id);
  return root.offsetHeight === menu.scrollHeight && menu.offsetHeight === menu.scrollHeight;
};

/**
 * Browser-side helper. Counts the elements in the menu that still have inline styles.
 * @returns {number}
 */
const countInlineStyles = () => [...document.querySelectorAll('#menu, #menu *')].filter(el => el.style.length > 0).length;

/**
 * Browser-side helper. Resolves after two animation frames.
 */
const waitForTwoFrames = () => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));

/**
 * Loads the demo page with its default options and waits for the Drilldown to be attached.
 * Used with test.beforeEach in suites that don't need an options preset.
 * @param {{ page: import('@playwright/test').Page }} fixtures
 */
const loadDemoPage = async ({ page }) => {
  await page.goto('/');
  await page.waitForFunction(getDrilldownInstance);
};

/**
 * @param {import('@playwright/test').Page} page
 * @param {string} id - The menu id.
 */
const getMenu = (page, id) => page.locator(`#${id}`);

/**
 * @param {import('@playwright/test').Page} page
 * @param {string} id - The submenu id.
 */
const getSubmenuButton = (page, id) => page.locator(`[aria-controls="${id}"]`);

/**
 * @param {import('@playwright/test').Page} page
 * @param {string} id - The submenu id.
 */
const getBackButton = (page, id) => page.locator(`#${id} > [data-js-menu-back]`);

/**
 * @param {import('@playwright/test').Page} page
 * @param {string} id - The submenu id.
 */
const getParentLink = (page, id) => page.locator(`#${id} > div > [data-js-menu-parent]`);

/**
 * The links in a menu's list, not including those in its submenus.
 * @param {import('@playwright/test').Page} page
 * @param {string} id - The menu id.
 */
const getMenuLinks = (page, id) => page.locator(`[data-js-menu-link-level="${levels[id]}"]`);

/**
 * Waits for the menu to finish animating in, then checks all of its links are showing
 * and the root menu is tall enough to show all of it.
 * @param {import('@playwright/test').Page} page
 * @param {string} id - The menu id.
 */
const expectMenuShown = async (page, id) => {
  const links = await getMenuLinks(page, id).all();
  if (id !== ROOT) {
    links.push(getBackButton(page, id), getParentLink(page, id));
  }

  for (const link of links) {
    await expect(link).toBeVisible();
    await expect(link).toHaveCSS('opacity', '1');
  }
  await expect.poll(() => page.evaluate(isMenuFullHeight, id)).toBe(true);
};

/**
 * Waits for the menu's links to be hidden.
 * @param {import('@playwright/test').Page} page
 * @param {string} id - The menu id.
 */
const expectMenuHidden = async (page, id) => {
  for (const link of await getMenuLinks(page, id).all()) {
    await expect(link).toBeHidden();
  }
};

test.describe('Moving between levels', () => {
  test.beforeEach(loadDemoPage);

  test('submenu is shown when its button is clicked', async ({ page }) => {
    // Act
    await getSubmenuButton(page, 'menu_1').click();

    // Assert
    await expectMenuShown(page, 'menu_1');
    await expectMenuHidden(page, ROOT);
  });

  test('parent menu is shown again when the back button is clicked', async ({ page }) => {
    // Arrange
    await getSubmenuButton(page, 'menu_1').click();
    await expectMenuShown(page, 'menu_1');

    // Act
    await getBackButton(page, 'menu_1').click();

    // Assert
    await expectMenuShown(page, ROOT);
    await expectMenuHidden(page, 'menu_1');
  });

  test('menu moves down two levels and back up again', async ({ page }) => {
    // Act
    await getSubmenuButton(page, 'menu_1').click();
    await expectMenuShown(page, 'menu_1');
    await getSubmenuButton(page, 'menu_2').click();

    // Assert
    await expectMenuShown(page, 'menu_2');
    await expectMenuHidden(page, 'menu_1');

    // Act
    await getBackButton(page, 'menu_2').click();

    // Assert
    await expectMenuShown(page, 'menu_1');
    await expectMenuHidden(page, 'menu_2');

    // Act
    await getBackButton(page, 'menu_1').click();

    // Assert
    await expectMenuShown(page, ROOT);
    await expectMenuHidden(page, 'menu_1');
  });

  test('menu moves between levels with the keyboard', async ({ page }) => {
    // Arrange
    await getSubmenuButton(page, 'menu_1').focus();

    // Act
    await page.keyboard.press('Enter');

    // Assert
    await expectMenuShown(page, 'menu_1');

    // Act
    await getBackButton(page, 'menu_1').focus();
    await page.keyboard.press('Space');

    // Assert
    await expectMenuShown(page, ROOT);
  });

  test('only the open menu\'s links can be reached with Tab', async ({ page }) => {
    // Arrange
    await getSubmenuButton(page, 'menu_1').click();
    await expectMenuShown(page, 'menu_1');
    await getParentLink(page, 'menu_1').focus();

    // Act
    const focusOrder = [];
    for (let i = 0; i < 5; i++) {
      await page.keyboard.press('Tab');
      focusOrder.push(await page.evaluate(() => document.getElementById('menu').contains(document.activeElement)
        ? document.activeElement.textContent.trim()
        : 'outside the menu'));
    }

    // Assert the hidden top level and the closed third level are skipped
    expect(focusOrder).toEqual(['Second level 1', 'Second level 2 »', 'Second level 3', '« Go back', 'outside the menu']);
  });

  test('focus moves into the submenu when it\'s opened with the keyboard', async ({ page }) => {
    // Arrange
    await getSubmenuButton(page, 'menu_1').focus();

    // Act
    await page.keyboard.press('Enter');

    // Assert
    await expectMenuShown(page, 'menu_1');
    await expect(page.locator('#menu_1 :focus')).toHaveCount(1);
  });

  test('focus returns to the submenu\'s button when going back with the keyboard', async ({ page }) => {
    // Arrange
    await getSubmenuButton(page, 'menu_1').click();
    await expectMenuShown(page, 'menu_1');
    await getBackButton(page, 'menu_1').focus();

    // Act
    await page.keyboard.press('Enter');

    // Assert
    await expectMenuShown(page, ROOT);
    await expect(getSubmenuButton(page, 'menu_1')).toBeFocused();
  });
});

test.describe('Menu height', () => {
  test.beforeEach(loadDemoPage);

  test('menu height follows the open submenu when its content changes size', async ({ page }) => {
    // Arrange
    const root = getMenu(page, ROOT);
    await getSubmenuButton(page, 'menu_1').click();
    await expectMenuShown(page, 'menu_1');
    const heightBefore = await root.evaluate(el => el.offsetHeight);

    // Act
    await page.addStyleTag({ content: 'html { font-size: 24px; }' });

    // Assert the menu grew to fit the bigger text, rather than cutting it off
    await expect.poll(() => root.evaluate(el => el.offsetHeight)).toBeGreaterThan(heightBefore);
    await expect.poll(() => page.evaluate(isMenuFullHeight, 'menu_1')).toBe(true);
  });

  test('menu fits its own content again after going back to the top level', async ({ page }) => {
    // Arrange
    const root = getMenu(page, ROOT);
    await getSubmenuButton(page, 'menu_1').click();
    await expectMenuShown(page, 'menu_1');
    await getBackButton(page, 'menu_1').click();
    await expectMenuShown(page, ROOT);
    const heightBefore = await root.evaluate(el => el.offsetHeight);

    // Act
    await page.addStyleTag({ content: 'html { font-size: 24px; }' });
    await page.evaluate(waitForTwoFrames);

    // Assert the menu grew with its own content, and wasn't set to the closed submenu's height
    expect(await root.evaluate(el => el.offsetHeight)).toBeGreaterThan(heightBefore);
    expect(await root.evaluate(el => el.style.height)).toBe('auto');
  });

  test('menu height follows a submenu\'s content after going back up to it', async ({ page }) => {
    // Arrange
    await getSubmenuButton(page, 'menu_1').click();
    await expectMenuShown(page, 'menu_1');
    await getSubmenuButton(page, 'menu_2').click();
    await expectMenuShown(page, 'menu_2');
    await getBackButton(page, 'menu_2').click();
    await expectMenuShown(page, 'menu_1');

    // Act
    await page.addStyleTag({ content: 'html { font-size: 24px; }' });

    // Assert
    await expect.poll(() => page.evaluate(isMenuFullHeight, 'menu_1')).toBe(true);
  });
});

test.describe('Animation', () => {
  test.beforeEach(async ({ page }) => {
    // Slows each part of the transitions to 0.5s, so clicks can be made while they're running
    await page.goto('/?test=slow');
    await page.waitForFunction(getDrilldownInstance);
  });

  test('transitions last as long as the childTweenOptions and parentTweenOptions durations', async ({ page }) => {
    // Act
    const childStart = Date.now();
    await getSubmenuButton(page, 'menu_1').click();
    await expectMenuShown(page, 'menu_1');

    // Assert the transition took around 1.5s rather than the default 0.6s
    expect(Date.now() - childStart).toBeGreaterThan(1200);

    // Act
    const parentStart = Date.now();
    await getBackButton(page, 'menu_1').click();
    await expectMenuShown(page, ROOT);

    // Assert the transition took around 1.5s rather than the default 0.6s
    expect(Date.now() - parentStart).toBeGreaterThan(1200);
  });

  test('clicks in the menu are ignored until the transition has finished', async ({ page }) => {
    // Arrange
    await getSubmenuButton(page, 'menu_1').click();
    await expectMenuShown(page, 'menu_1');
    await getBackButton(page, 'menu_1').click();
    await expect(getBackButton(page, 'menu_1')).not.toHaveCSS('opacity', '1');

    // Act
    await getSubmenuButton(page, 'menu_2').click({ force: true });

    // Assert the menu finished going back up, and didn't also go down to the third level
    await expectMenuShown(page, ROOT);
    await expectMenuHidden(page, 'menu_2');
  });

  test('reset() part way through a transition leaves the menu at the top level', async ({ page }) => {
    // Arrange
    const drilldownInstance = await page.waitForFunction(getDrilldownInstance);
    await getSubmenuButton(page, 'menu_1').click();
    await expect(getSubmenuButton(page, 'menu_1')).not.toHaveCSS('opacity', '1');

    // Act
    await drilldownInstance.evaluate(drilldown => drilldown.reset());
    // Waits for the rest of the 1.5s transition to have played, if it wasn't stopped
    await page.waitForTimeout(1500);

    // Assert
    await expectMenuShown(page, ROOT);
    await expectMenuHidden(page, 'menu_1');
  });
});

test.describe('Callbacks', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/?test=callbacks');
    await page.waitForFunction(getDrilldownInstance);
  });

  test('callbacks are called in order with the current and target menus', async ({ page }) => {
    // Arrange
    const drilldownInstance = await page.waitForFunction(getDrilldownInstance);

    // Act
    await getSubmenuButton(page, 'menu_1').click();
    await expectMenuShown(page, 'menu_1');
    await getBackButton(page, 'menu_1').click();
    await expectMenuShown(page, ROOT);
    await drilldownInstance.evaluate(drilldown => drilldown.reset());

    // Assert each callback was called once, with the ids of the menu moved from and to
    await expect(getMenu(page, ROOT)).toHaveAttribute(
      'data-callbacks',
      'childStart:menu>menu_1 childComplete:menu>menu_1 parentStart:menu_1>menu parentComplete:menu_1>menu reset'
    );
  });

  test('callbacks are only called once when a submenu button is double-clicked', async ({ page }) => {
    // Act
    await getSubmenuButton(page, 'menu_1').dblclick();

    // Assert
    await expectMenuShown(page, 'menu_1');
    await expect(getMenu(page, ROOT)).toHaveAttribute('data-callbacks', 'childStart:menu>menu_1 childComplete:menu>menu_1');
  });
});

test.describe('reset()', () => {
  test.beforeEach(loadDemoPage);

  test('reset() puts the menu back to the top level', async ({ page }) => {
    // Arrange
    const drilldownInstance = await page.waitForFunction(getDrilldownInstance);
    await getSubmenuButton(page, 'menu_1').click();
    await expectMenuShown(page, 'menu_1');
    await getSubmenuButton(page, 'menu_2').click();
    await expectMenuShown(page, 'menu_2');

    // Act
    await drilldownInstance.evaluate(drilldown => drilldown.reset());

    // Assert
    await expectMenuShown(page, ROOT);
    await expectMenuHidden(page, 'menu_1');
    await expectMenuHidden(page, 'menu_2');
    expect(await page.evaluate(countInlineStyles)).toBe(0);
  });

  test('menu still moves between levels after reset()', async ({ page }) => {
    // Arrange
    const drilldownInstance = await page.waitForFunction(getDrilldownInstance);
    await getSubmenuButton(page, 'menu_1').click();
    await expectMenuShown(page, 'menu_1');
    await drilldownInstance.evaluate(drilldown => drilldown.reset());

    // Act
    await getSubmenuButton(page, 'menu_1').click();

    // Assert
    await expectMenuShown(page, 'menu_1');
  });

  test('closed submenu no longer sets the menu height after reset()', async ({ page }) => {
    // Arrange
    const root = getMenu(page, ROOT);
    const drilldownInstance = await page.waitForFunction(getDrilldownInstance);
    await getSubmenuButton(page, 'menu_1').click();
    await expectMenuShown(page, 'menu_1');
    await drilldownInstance.evaluate(drilldown => drilldown.reset());
    const heightBefore = await root.evaluate(el => el.offsetHeight);

    // Act
    await page.addStyleTag({ content: 'html { font-size: 24px; }' });
    await page.evaluate(waitForTwoFrames);

    // Assert the menu grew with its own content, and wasn't set to the closed submenu's height
    expect(await root.evaluate(el => el.offsetHeight)).toBeGreaterThan(heightBefore);
    expect(await root.evaluate(el => el.style.height)).toBe('');
  });
});

test.describe('destroy()', () => {
  test('menu is reset and stops responding after destroy() is called', async ({ page }) => {
    // Arrange
    await page.goto('/');
    const drilldownInstance = await page.waitForFunction(getDrilldownInstance);
    await getSubmenuButton(page, 'menu_1').click();
    await expectMenuShown(page, 'menu_1');

    // Act
    await drilldownInstance.evaluate(drilldown => drilldown.destroy());

    // Assert
    await expectMenuShown(page, ROOT);
    await expectMenuHidden(page, 'menu_1');

    // Act
    await getSubmenuButton(page, 'menu_1').click();
    // Waits for the default 0.6s transition to have played, if one was started
    await page.waitForTimeout(600);

    // Assert clicking the button no longer opens the submenu
    await expectMenuShown(page, ROOT);
    await expectMenuHidden(page, 'menu_1');
  });
});

test.describe('Markup', () => {
  markupVariants.forEach(({ preset, description }) => {
    test(description, async ({ page }) => {
      // Arrange
      await page.goto(`/?test=${preset}`);
      await page.waitForFunction(getDrilldownInstance);

      // Act
      await getSubmenuButton(page, 'menu_1').click();

      // Assert
      await expectMenuShown(page, 'menu_1');
      await expectMenuHidden(page, ROOT);

      // Act
      await getBackButton(page, 'menu_1').click();

      // Assert
      await expectMenuShown(page, ROOT);
      await expectMenuHidden(page, 'menu_1');
    });
  });

  test('opening a menu leaves the back button and parent link of the submenus inside it alone', async ({ page }) => {
    // Arrange
    await loadDemoPage({ page });

    // Act
    await getSubmenuButton(page, 'menu_1').click();

    // Assert menu_1's back button comes after menu_2's in the markup, but only menu_1's was animated
    await expectMenuShown(page, 'menu_1');
    await expect(getBackButton(page, 'menu_2')).not.toHaveAttribute('style');
    await expect(getParentLink(page, 'menu_2')).not.toHaveAttribute('style');
  });
});

test.describe('Options', () => {
  test('menu moves between levels straight away when the durations are 0', async ({ page }) => {
    // Arrange
    await page.goto('/?test=no-animation');
    await page.waitForFunction(getDrilldownInstance);

    // Act
    await getSubmenuButton(page, 'menu_1').click();
    await page.evaluate(waitForTwoFrames);

    // Assert the transition finished within two frames, rather than taking the default 0.6s
    expect(await page.evaluate(isMenuFullHeight, 'menu_1')).toBe(true);
    await expectMenuShown(page, 'menu_1');

    // Act
    await getBackButton(page, 'menu_1').click();
    await page.evaluate(waitForTwoFrames);

    // Assert
    expect(await page.evaluate(isMenuFullHeight, ROOT)).toBe(true);
    await expectMenuShown(page, ROOT);
    await expectMenuHidden(page, 'menu_1');
  });
});
