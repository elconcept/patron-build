// One-time private-bucket bootstrap for the Patron backend container.
const endpoint = 'http://minio:9000';
const timeoutMs = 5000;
let stage = 'config';

async function run() {
  const { randomBytes, randomUUID } = require('node:crypto');
  const { S3Client, HeadBucketCommand, CreateBucketCommand, PutObjectCommand,
    GetObjectCommand, DeleteObjectCommand } = require('/app/node_modules/@aws-sdk/client-s3');
  const env = process.env;
  const bucket = env.R2_BUCKET_NAME;
  if (env.R2_ENDPOINT_URL !== endpoint || typeof bucket !== 'string' ||
      !/^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/.test(bucket) ||
      !env.R2_ACCESS_KEY_ID || !env.R2_SECRET_ACCESS_KEY) throw new Error('config');
  const client = new S3Client({
    region: 'us-east-1', endpoint, forcePathStyle: true, maxAttempts: 1,
    credentials: { accessKeyId: env.R2_ACCESS_KEY_ID, secretAccessKey: env.R2_SECRET_ACCESS_KEY },
  });
  const send = (Command, input) => client.send(new Command(input), {
    abortSignal: AbortSignal.timeout(timeoutMs),
  });
  let owned = false;
  let failed = null;
  const key = `patron-bootstrap-${randomUUID()}`;
  try {
    stage = 'bucket';
    try {
      await send(HeadBucketCommand, { Bucket: bucket });
    } catch (error) {
      const status = error && error.$metadata && error.$metadata.httpStatusCode;
      if (status !== 404) throw error;
      try {
        await send(CreateBucketCommand, { Bucket: bucket });
      } catch (createError) {
        const code = createError && createError.$metadata && createError.$metadata.httpStatusCode;
        const name = createError && createError.name;
        if (code !== 409 || name !== 'BucketAlreadyOwnedByYou') {
          throw createError;
        }
      }
    }
    const expected = Buffer.concat([Buffer.from('patron-synthetic-'), randomBytes(16)]);
    stage = 'put';
    await send(PutObjectCommand, {
      Bucket: bucket, Key: key, Body: expected, ContentType: 'application/octet-stream', IfNoneMatch: '*',
    });
    owned = true;
    stage = 'get';
    const response = await send(GetObjectCommand, { Bucket: bucket, Key: key });
    if (!response.Body) throw new Error('empty');
    const actual = Buffer.from(await response.Body.transformToByteArray());
    stage = 'compare';
    if (!actual.equals(expected)) throw new Error('mismatch');
    stage = 'anonymous';
    const url = new URL(`/${encodeURIComponent(bucket)}/${encodeURIComponent(key)}`, endpoint);
    const res = await fetch(url, {
      method: 'GET', redirect: 'manual', signal: AbortSignal.timeout(timeoutMs),
      headers: { Accept: '*/*' },
    });
    if (res.body) await res.body.cancel();
    if (res.status !== 403) throw new Error('anonymous');
  } catch {
    failed = stage;
  } finally {
    if (owned) {
      try { await send(DeleteObjectCommand, { Bucket: bucket, Key: key }); }
      catch { if (!failed) failed = 'cleanup'; }
    }
    if (typeof client.destroy === 'function') client.destroy();
  }
  if (failed) {
    const error = new Error('bootstrap');
    error.stage = failed;
    throw error;
  }
}
run().then(() => console.log('bucket bootstrap ok'), (error) => {
  process.exitCode = 1;
  console.error(`bucket bootstrap failed at ${(error && error.stage) || stage}`);
});
