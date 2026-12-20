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

async function projectDirectory(field: string, project: string) {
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
  const texts = await Promise.all(files.filter(name => /\.txt$/i.test(name)).map(async name => ({
    name,
    text: (await readFile(path.join(directory, name), "utf8").catch(() => "")).trim(),
  })));
  return {
    texts: texts.filter(item => item.text),
    pdfs: files.filter(name => /\.pdf$/i.test(name)),
    folders: items.filter(item => item.isDirectory()).map(item => item.name),
  };
}

async function fieldContent(name: string, directory: string) {
  const { texts, pdfs, folders } = await content(directory);
  const companies = await Promise.all(folders.map(async company => {
    const files = await content(path.join(directory, company));
    return files.texts.map(file => ({
      id: JSON.stringify([name, company, file.name]),
      title: file.text,
      company,
      pdfs: files.pdfs,
    }));
  }));
  return { name, descriptions: texts.map(file => file.text), pdfs, projects: companies.flat() };
}

export async function researchCatalog() {
  const fields = (await entries(root)).filter(item => item.isDirectory());
  return Promise.all(fields.map(({ name }) => fieldContent(name, path.join(root, name))));
}

export async function projectTitle(field: string, id: string) {
  const directory = await child(root, field);
  if (!directory) return;
  const { projects } = await fieldContent(field, directory);
  return projects.find(project => project.id === id)?.title;
}

export type ResearchCatalog = Awaited<ReturnType<typeof researchCatalog>>;
