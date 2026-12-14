const fs = require('node:fs/promises');
const path = require('node:path');
const tus = require('tus-js-client');

const ROOT = path.resolve(__dirname, '..');
const RELEASE_DIR = path.join(ROOT, 'release');
const ENV_FILE = path.join(ROOT, '.env.update');

const BUCKET = 'ecole-jennate-updates';
const CHUNK_SIZE = 6 * 1024 * 1024;

function parseEnv(source) {
  const result = {};

  for (const line of source.split(/\r?\n/)) {
    const trimmed = line.trim();

    if (!trimmed || trimmed.startsWith('#')) continue;

    const index = trimmed.indexOf('=');
    if (index < 1) continue;

    result[trimmed.slice(0, index).trim()] =
      trimmed.slice(index + 1).trim().replace(/^['"]|['"]$/g, '');
  }

  return result;
}

function uploadFile(projectUrl, secretKey, file, relativeName) {
  return new Promise(async (resolve, reject) => {
    try {
      const buffer = await fs.readFile(file);
      const sizeMB = (buffer.length / 1024 / 1024).toFixed(2);

      const contentType = relativeName.endsWith('.yml')
        ? 'text/yaml'
        : relativeName.endsWith('.blockmap')
          ? 'application/octet-stream'
          : 'application/vnd.microsoft.portable-executable';

      const endpoint = `${projectUrl}/storage/v1/upload/resumable`;

      console.log(`\nDébut upload: ${relativeName} (${sizeMB} MB)`);

      const upload = new tus.Upload(buffer, {
        endpoint,
        chunkSize: CHUNK_SIZE,
        retryDelays: [0, 3000, 5000, 10000, 20000, 30000],

        headers: {
          apikey: secretKey,
        },

        metadata: {
          bucketName: BUCKET,
          objectName: relativeName,
          contentType,
          cacheControl: '3600',
        },

        uploadSize: buffer.length,

        onError(error) {
          reject(error);
        },

        onProgress(bytesUploaded, bytesTotal) {
          const percentage = ((bytesUploaded / bytesTotal) * 100).toFixed(1);
          const uploadedMB = (bytesUploaded / 1024 / 1024).toFixed(2);
          const totalMB = (bytesTotal / 1024 / 1024).toFixed(2);

          process.stdout.write(
            `\r${relativeName}: ${percentage}% (${uploadedMB}/${totalMB} MB)`
          );
        },

        onSuccess() {
          console.log(`\nUpload OK: ${relativeName}`);
          resolve();
        },
      });

      upload.start();
    } catch (error) {
      reject(error);
    }
  });
}

async function main() {
  const env = parseEnv(await fs.readFile(ENV_FILE, 'utf8'));

  const projectUrl = (env.SUPABASE_URL || '').replace(/\/$/, '');
  const secretKey = env.SUPABASE_SERVICE_ROLE_KEY;

  if (!projectUrl || !secretKey) {
    throw new Error('SUPABASE_URL ou SUPABASE_SERVICE_ROLE_KEY manquant.');
  }

  const entries = await fs.readdir(RELEASE_DIR, {
    withFileTypes: true,
  });

  const files = entries
    .filter((entry) => entry.isFile())
    .map((entry) => path.join(RELEASE_DIR, entry.name));

  const installer = files.find((file) => /\.exe$/i.test(file));
  const blockmap = files.find((file) => /\.exe\.blockmap$/i.test(file));
  const manifest = files.find((file) => /^latest\.yml$/i.test(path.basename(file)));

  if (!installer) throw new Error('Installateur .exe introuvable.');
  if (!blockmap) throw new Error('Fichier .exe.blockmap introuvable.');
  if (!manifest) throw new Error('latest.yml introuvable.');

  console.log('\n========== PUBLICATION ÉCOLE JENNATE ==========\n');

  await uploadFile(
    projectUrl,
    secretKey,
    installer,
    path.basename(installer)
  );

  await uploadFile(
    projectUrl,
    secretKey,
    blockmap,
    path.basename(blockmap)
  );

  // Le manifeste est publié en dernier.
  await uploadFile(
    projectUrl,
    secretKey,
    manifest,
    'latest.yml'
  );

  console.log('\n==============================================');
  console.log('PUBLICATION TERMINÉE AVEC SUCCÈS');
  console.log('==============================================\n');
}

main().catch((error) => {
  console.error('\nPublication impossible:', error.message);
  process.exitCode = 1;
});