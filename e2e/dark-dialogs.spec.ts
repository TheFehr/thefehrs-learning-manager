import { test, expect, useBaseWorld, disableTour } from "@thefehr/foundry-playwright";
import {
  forceClick,
  waitForGameReady,
  pinnedPackages,
  snapshot,
  activateBlankScene,
  useDarkTheme,
} from "./utils";

const moduleId = "thefehrs-learning-manager";

useBaseWorld(test, {
  worldId: "test-world",
  systemId: "dnd5e",
  moduleId: [moduleId, "tidy5e-sheet"],
  ...pinnedPackages,
  adminPassword: "admin",
  backupName: "fp-base-dark-dialogs",
  setupWorld: async ({ page }) => {
    await waitForGameReady(page);
    await disableTour(page);
    await activateBlankScene(page);
    await page.evaluate(async (moduleId) => {
      const actor = await Actor.create({ name: "Esha", type: "character" });
      const item = await Item.create({
        name: "Rune Smithing",
        type: "feat",
        system: { type: { value: "feat" } },
        flags: {
          [moduleId]: {
            isLearningProject: true,
            projectData: { target: 300, progress: 0, requirements: [] },
          },
        },
      });
      const settings = (game as any).settings;
      await settings.set(moduleId, "timeUnits", [
        { id: "hour", name: "Hour", short: "h", isBulk: false, ratio: 1 },
        { id: "week", name: "Work Week", short: "ww", isBulk: true, ratio: 40 },
      ]);
      const engine = (game as any).modules.get(moduleId).api.ProjectEngine;
      await engine.initiateProjectFromItem(actor, item);
      await actor!.setFlag(moduleId as any, "bank" as any, { total: 100 });
      await engine.syncAllProjectActivities();
    }, moduleId);
  },
});

test("add-entry dialog in a dark window", async ({ page, deprecationTracker }) => {
  deprecationTracker.registerIgnore("Deprecated since Version DnD5e");
  await useDarkTheme(page);

  const appId = await page.evaluate(async (moduleId) => {
    const app = new ((game as any).settings.menus.get(`${moduleId}.massEditMenu`).type)();
    await app.render(true);
    return app.id as string;
  }, moduleId);

  const app = page.locator(`[id="${appId}"]`);
  await forceClick(app.getByRole("button", { name: /Add \/ Create Project/i }));
  await expect(app.locator(".add-entity-dialog")).toBeVisible({
    timeout: 15000,
  });
  await snapshot(app, "add-entry-dialog-dark");
});

test("training resolution dialog in a dark window", async ({ page, deprecationTracker }) => {
  deprecationTracker.registerIgnore("Deprecated since Version DnD5e");
  await useDarkTheme(page);

  await page.evaluate(async (moduleId) => {
    const settings = (game as any).settings;
    await settings.set(moduleId, "rules", {
      ...settings.get(moduleId, "rules"),
      nonBulkMethod: "roll",
      bulkMethod: "roll",
      checkDC: 10,
    });
    const actor = (game as any).actors.getName("Esha");
    const project = actor.items.find((i: any) => i.name.includes("Rune Smithing"));
    const activities = project.system.activities.contents;
    activities.find((a: any) => a.name.includes("Work Week")).use();
  }, moduleId);

  const dialog = page.locator(".application").filter({ has: page.locator(".training-resolution") });
  await expect(dialog.locator(".warning")).toBeVisible({ timeout: 20000 });
  await snapshot(dialog, "training-resolution-dialog-dark");
});
