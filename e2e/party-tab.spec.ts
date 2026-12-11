import { test, expect, useBaseWorld, disableTour } from "@thefehr/foundry-playwright";
import {
  forceClick,
  waitForGameReady,
  pinnedPackages,
  snapshot,
  activateBlankScene,
} from "./utils";

const moduleId = "thefehrs-learning-manager";

useBaseWorld(test, {
  worldId: "test-world",
  systemId: "dnd5e",
  moduleId: [moduleId, "tidy5e-sheet"],
  ...pinnedPackages,
  adminPassword: "admin",
  backupName: "fp-base-party-tab",
  setupWorld: async ({ page }) => {
    await waitForGameReady(page);
    await disableTour(page);
    await activateBlankScene(page);
    await page.evaluate(async (moduleId) => {
      const members = [];
      for (const [name, progress] of [
        ["Esha", 64],
        ["Pixie", null],
      ] as const) {
        const actor = await Actor.create({ name, type: "character" });
        members.push({ actor: actor!.id });
        if (progress === null) continue;
        const item = await Item.create({
          name: "Rune Smithing",
          type: "feat",
          system: { type: { value: "feat" } },
          flags: {
            [moduleId]: { isLearningProject: true, projectData: { target: 300, requirements: [] } },
          },
        });
        const engine = (game as any).modules.get(moduleId).api.ProjectEngine;
        const project = await engine.initiateProjectFromItem(actor, item);
        await project.update({
          name: `Rune Smithing (${progress}/300)`,
          [`flags.${moduleId}.projectData.progress`]: progress,
        });
      }
      const group = await Actor.create({
        name: "Party",
        type: "group",
        flags: { core: { sheetClass: "dnd5e.Tidy5eGroupSheetQuadrone" } },
      });
      await group!.update({ "system.members": members } as any);
    }, moduleId);
  },
});

test("Group Learning tab renders in a dark sheet", async ({ page, deprecationTracker }) => {
  deprecationTracker.registerIgnore("Deprecated since Version DnD5e");
  await page.evaluate(async () => {
    const settings = (game as any).settings;
    const ui = settings.get("core", "uiConfig");
    await settings.set("core", "uiConfig", {
      ...(ui.toObject?.() ?? ui),
      colorScheme: { applications: "dark", interface: "dark" },
    });
    await (game as any).actors.getName("Party").sheet.render(true);
  });
  const sheet = page.locator(".application").filter({ hasText: "Group Learning" }).first();
  await forceClick(sheet.getByRole("tab", { name: /Group Learning/i }));
  await expect(sheet.locator(".party-learning-container")).toBeVisible({ timeout: 15000 });

  // The tab must inherit the sheet's theme colors rather than redeclare the light-theme ones.
  const textColor = (el: Element) =>
    getComputedStyle(el).getPropertyValue("--t5e-color-text-default").trim();
  expect(await sheet.locator(".party-learning-container").evaluate(textColor)).toBe(
    await sheet.locator(".window-content").evaluate(textColor),
  );

  await snapshot(sheet, "party-tab-dark");
});
