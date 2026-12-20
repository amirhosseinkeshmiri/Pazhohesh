import { lstat, readdir, readFile } from "node:fs/promises";
import path from "node:path";

const root = path.join(process.cwd(), "تایید نهایی (1)");

async function entries(directory: string) {
  try {
    if (!(await lstat(directory)).isDirectory()) return [];
    return await readdir(directory, { withFileTypes: true });
  } catch {
    return [];
  }
}

// Only descend through exact names of real directories, never symbolic links.
async function child(directory: string, name: string) {
  const match = (await entries(directory)).find(entry => entry.isDirectory() && entry.name === name);
  return match && path.join(directory, match.name);
}

export async function projectDirectory(field: string, project: string) {
  const directory = await child(root, field);
  return directory && child(directory, project);
}

export async function referencePdf(field: string, project: string | null, file: string) {
  if (!/\.pdf$/i.test(file)) return;
  const directory = project === null ? await child(root, field) : await projectDirectory(field, project);
  if (!directory) return;
  const match = (await entries(directory)).find(entry => entry.isFile() && entry.name === file);
  if (match) return readFile(path.join(directory, match.name));
}

async function content(directory: string) {
  const items = await entries(directory);
  const files = items.filter(item => item.isFile()).map(item => item.name);
  const descriptions = await Promise.all(files.filter(name => /\.txt$/i.test(name)).map(name =>
    readFile(path.join(directory, name), "utf8").catch(() => "")
  ));
  return {
    descriptions: descriptions.filter(text => text.trim()),
    pdfs: files.filter(name => /\.pdf$/i.test(name)),
    folders: items.filter(item => item.isDirectory()).map(item => item.name),
  };
}

export async function researchCatalog() {
  const fields = (await entries(root)).filter(item => item.isDirectory());
  return Promise.all(fields.map(async ({ name }) => {
    const directory = path.join(root, name);
    const { descriptions, pdfs, folders } = await content(directory);
    const projects = await Promise.all(folders.map(async title => {
      const project = await content(path.join(directory, title));
      return { name: title, descriptions: project.descriptions, pdfs: project.pdfs };
    }));
    return { name, descriptions, pdfs, projects };
  }));
}

export type ResearchCatalog = Awaited<ReturnType<typeof researchCatalog>>;
