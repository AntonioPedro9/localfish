import { app, Menu } from "electron";

import type { MenuItemConstructorOptions } from "electron";

export function configureApplicationMenu(): void {
  if (process.platform === "darwin") {
    Menu.setApplicationMenu(Menu.buildFromTemplate(buildMacApplicationMenuTemplate(app.isPackaged)));
    return;
  }

  if (app.isPackaged) {
    Menu.setApplicationMenu(null);
  }
}

function buildMacApplicationMenuTemplate(isPackaged: boolean): MenuItemConstructorOptions[] {
  const template: MenuItemConstructorOptions[] = [{ role: "appMenu" }, { role: "editMenu" }, { role: "windowMenu" }];

  if (!isPackaged) {
    template.splice(2, 0, { role: "viewMenu" });
  }

  return template;
}
