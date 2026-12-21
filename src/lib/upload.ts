import { randomUUID } from "node:crypto";
import { constants } from "node:fs";
import { lstat, mkdir, open, realpath, unlink, writeFile } from "node:fs/promises";
import path from "node:path";

const MAX_FILE_SIZE = 50 * 1024 * 1024;
const MIME_BY_EXTENSION: Record<string, readonly string[]> = {
  ".pdf": ["application/pdf"],
  ".doc": ["application/msword", "application/octet-stream"],
  ".docx": ["application/vnd.openxmlformats-officedocument.wordprocessingml.document", "application/octet-stream"],
  ".zip": ["application/zip", "application/x-zip-compressed", "application/octet-stream"],
};

export function optionalFile(form: FormData, name: string) {
  const entry = form.get(name);
  return entry instanceof File && entry.size > 0 ? entry : null;
}

export function validateFile(file: File | null, allowed: readonly string[]) {
  if (!file) return null;
  if (file.size > MAX_FILE_SIZE) return "حجم فایل نباید بیشتر از ۵۰ مگابایت باشد.";
  const extension = path.extname(file.name).toLowerCase();
  if (!allowed.includes(extension)) return "فرمت فایل انتخاب‌شده مجاز نیست.";
  const allowedMimes = MIME_BY_EXTENSION[extension] ?? [];
  if (file.type && !allowedMimes.includes(file.type)) return "نوع فایل انتخاب‌شده با فرمت آن مطابقت ندارد.";
  return null;
}

const directories = {
  researcher: "researchers",
  company: "companies/attachments",
  "company-form": "companies/completed-forms",
} as const;
export type AttachmentKind = keyof typeof directories;

export function isAttachmentKind(value: string): value is AttachmentKind {
  return Object.hasOwn(directories, value);
}

const publicRoot = path.resolve("public");
const legacyRoot = path.join(publicRoot, "uploads");

function privateRoot() {
  const root = path.resolve(process.env.APPLICANT_UPLOAD_DIR || ".private-uploads");
  if (root === publicRoot || root.startsWith(publicRoot + path.sep)) {
    throw new Error("Invalid private storage configuration.");
  }
  return root;
}

function missing(error: unknown) {
  return ["ENOENT", "ENOTDIR", "ELOOP"].includes((error as NodeJS.ErrnoException).code ?? "");
}

// Only server-defined directories. Never follow links inside either storage tree.
async function storageDirectory(root: string, kind: AttachmentKind, create = false) {
  let directory = root;
  if (create) await mkdir(root, { recursive: true, mode: 0o700 });
  if (await realpath(root) !== root) throw new Error("Invalid upload root.");
  for (const segment of directories[kind].split("/")) {
    directory = path.join(directory, segment);
    if (create) await mkdir(directory, { recursive: true, mode: 0o700 });
    if (!(await lstat(directory)).isDirectory()) return null;
  }
  return directory;
}

function safeName(name: string) {
  return name && !/[\\/\p{Cc}\u202a-\u202e\u2066-\u2069]/u.test(name) &&
    Object.hasOwn(MIME_BY_EXTENSION, path.extname(name).toLowerCase());
}

export async function saveFile(file: File, kind: AttachmentKind) {
  const directory = await storageDirectory(privateRoot(), kind, true);
  if (!directory) throw new Error("Invalid upload directory.");
  const extension = path.extname(file.name).toLowerCase();
  if (!Object.hasOwn(MIME_BY_EXTENSION, extension)) throw new Error("Invalid upload extension.");
  const filename = randomUUID() + extension;
  const absolutePath = path.join(directory, filename);
  const options = { flag: "wx", mode: 0o600 };
  await writeFile(absolutePath, Buffer.from(await file.arrayBuffer()), options);
  const paths = [absolutePath];
  // Keep original names out of storage keys, URLs and database exports.
  if (safeName(file.name)) {
    try {
      await writeFile(absolutePath + ".name", file.name, options);
      paths.push(absolutePath + ".name");
    } catch (error) {
      await cleanupFiles(paths);
      throw error;
    }
  }
  return { paths, storageKey: `/uploads/${directories[kind]}/${filename}` };
}

export async function cleanupFiles(paths: string[]) {
  const results = await Promise.allSettled(paths.map((filePath) => unlink(filePath)));
  const failures = results.filter((result) => result.status === "rejected").length;
  if (failures > 0) console.warn(`[upload] cleanup failed for ${failures} file(s)`);
}

function storedFilename(kind: AttachmentKind, value: string | null) {
  if (!value) return null;
  const relative = value.replace(/^\/?(?:public\/)?uploads\//, "");
  const prefix = directories[kind] + "/";
  if (!relative.startsWith(prefix)) return null;
  const name = relative.slice(prefix.length);
  return safeName(name) ? name : null;
}

export function attachmentHref(kind: AttachmentKind, id: string, value: string | null) {
  return storedFilename(kind, value) ? `/api/admin/attachments/${kind}/${encodeURIComponent(id)}` : null;
}

async function openRegularFile(filename: string) {
  const file = await open(filename, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  try {
    const stat = await file.stat();
    if (stat.isFile()) return { file, size: stat.size };
  } catch (error) {
    await file.close();
    throw error;
  }
  await file.close();
  return null;
}

async function originalName(filename: string, fallback: string) {
  try {
    const metadata = await openRegularFile(filename + ".name");
    if (!metadata) return fallback;
    try {
      if (metadata.size > 4096) return fallback;
      const name = await metadata.file.readFile("utf8");
      if (safeName(name) && path.extname(name).toLowerCase() === path.extname(fallback)) return name;
    } finally {
      await metadata.file.close();
    }
  } catch (error) {
    if (!missing(error)) throw error;
  }
  return fallback;
}

export async function openAttachment(kind: AttachmentKind, value: string | null) {
  const name = storedFilename(kind, value);
  if (!name) return null;
  const primary = privateRoot();
  for (const root of [primary, legacyRoot]) {
    try {
      const directory = await storageDirectory(root, kind);
      if (!directory) return null;
      const filename = path.join(directory, name);
      const downloadName = root === primary ? await originalName(filename, name) : name;
      const opened = await openRegularFile(filename);
      if (!opened) return null;
      return { ...opened, downloadName, type: MIME_BY_EXTENSION[path.extname(name).toLowerCase()][0] };
    } catch (error) {
      if (!missing(error)) throw error;
    }
  }
  return null;
}
