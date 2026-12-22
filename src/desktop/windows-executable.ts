import { readFile, rename, rm, writeFile } from 'node:fs/promises';
import { Data, NtExecutable, NtExecutableResource, Resource } from 'resedit';

export const WINDOWS_PRODUCT_NAME = 'Vexel for Claude';

/**
 * Gives electron.exe the product name and the icon of the app. At the first notification Electron looks in the Start
 * menu for a shortcut with the product name of its executable, and creates one when it finds none: with the original
 * name it adds an "Electron" entry with the app's AppUserModelID, which hides the one of the app.
 * Returns false when the executable already has the name.
 */
export async function brandWindowsExecutable({ electronPath, iconPath }: { electronPath: string; iconPath: string }): Promise<boolean> {
  const executable = NtExecutable.from(await readFile(electronPath), { ignoreCert: true });
  const resources = NtExecutableResource.from(executable);
  const version = Resource.VersionInfo.fromEntries(resources.entries)[0];
  if (!version) throw new Error(`No version information in ${electronPath}`);
  const languages = version.getAllLanguagesForStringValues();
  if (languages.length === 0) throw new Error(`No product name in ${electronPath}`);
  if (languages.every((language) => version.getStringValues(language).ProductName === WINDOWS_PRODUCT_NAME)) return false;

  for (const language of languages) {
    version.setStringValues(language, { ProductName: WINDOWS_PRODUCT_NAME, FileDescription: WINDOWS_PRODUCT_NAME });
  }
  version.outputToResourceEntries(resources.entries);

  // Windows shows the first icon group of an executable.
  const group = Resource.IconGroupEntry.fromEntries(resources.entries)[0];
  const icons = Data.IconFile.from(await readFile(iconPath)).icons.map((icon) => icon.data);
  Resource.IconGroupEntry.replaceIconsForResource(resources.entries, group?.id ?? 1, group?.lang ?? 1033, icons);
  resources.outputResource(executable);

  // Written beside and renamed: a failure never leaves a broken executable.
  const temporary = `${electronPath}.new`;
  try {
    await writeFile(temporary, Buffer.from(executable.generate()));
    await rename(temporary, electronPath);
  } catch (error) {
    await rm(temporary, { force: true });
    const code = (error as NodeJS.ErrnoException).code;
    if (code === 'EPERM' || code === 'EBUSY' || code === 'EACCES') {
      throw new Error(`Cannot change ${electronPath}. Quit Vexel for Claude from its tray icon and try again.`, { cause: error });
    }
    throw error;
  }
  return true;
}
