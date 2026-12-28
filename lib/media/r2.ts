import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";

const R2_ENDPOINT = "https://%s.r2.cloudflarestorage.com";

type R2Config = {
  endpoint: string;
  accessKeyId: string;
  secretAccessKey: string;
  region: "auto";
  bucket: string;
  publicUrl: string | undefined;
};

function loadConfig(): R2Config | null {
  const accountId = process.env.R2_ACCOUNT_ID;
  const accessKeyId = process.env.R2_ACCESS_KEY_ID;
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY;
  const bucket = process.env.R2_BUCKET;
  const publicUrl = process.env.R2_PUBLIC_URL;
  if (!accountId || !accessKeyId || !secretAccessKey || !bucket) {
    return null;
  }
  return {
    endpoint: R2_ENDPOINT.replace("%s", accountId),
    accessKeyId,
    secretAccessKey,
    region: "auto",
    bucket,
    publicUrl,
  };
}

let client: S3Client | null = null;
let resolved: R2Config | null = null;

export function getR2Config(): R2Config | null {
  const next = loadConfig();
  if (!next) {
    client = null;
    resolved = null;
    return null;
  }
  if (!client || resolved?.bucket !== next.bucket) {
    resolved = next;
    client = new S3Client({
      endpoint: resolved.endpoint,
      region: resolved.region,
      credentials: {
        accessKeyId: resolved.accessKeyId,
        secretAccessKey: resolved.secretAccessKey,
      },
    });
  }
  return resolved;
}

export function getR2Client(): S3Client | null {
  getR2Config();
  return client;
}

export function getR2Bucket(): string | undefined {
  return resolved?.bucket;
}

export function getR2PublicUrl(): string | undefined {
  return resolved?.publicUrl;
}

export function avatarUrl(key: string): string | null {
  return publicUrl(key);
}

export function publicUrl(key: string): string | null {
  const publicUrl = getR2PublicUrl();
  if (!publicUrl) return null;
  return `${publicUrl.replace(/\/$/, "")}/${key}`;
}

export async function putObject(
  key: string,
  body: Buffer,
  contentType: string,
): Promise<void> {
  const c = getR2Client();
  const bucket = getR2Bucket();
  if (!c || !bucket) {
    throw new Error(
      "R2 is not configured. Set R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, and R2_BUCKET.",
    );
  }
  await c.send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: key,
      Body: body,
      ContentType: contentType,
      CacheControl: "public, max-age=31536000, immutable",
    }),
  );
}

export async function deleteObject(key: string): Promise<void> {
  const c = getR2Client();
  const bucket = getR2Bucket();
  if (!c || !bucket) return;
  await c.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
}

export async function getObject(key: string): Promise<Buffer | null> {
  const c = getR2Client();
  const bucket = getR2Bucket();
  if (!c || !bucket) return null;
  const res = await c.send(new GetObjectCommand({ Bucket: bucket, Key: key }));
  const chunks: Uint8Array[] = [];
  const stream = res.Body as NodeJS.ReadableStream;
  for await (const chunk of stream) {
    chunks.push(chunk as Uint8Array);
  }
  return Buffer.concat(chunks);
}
