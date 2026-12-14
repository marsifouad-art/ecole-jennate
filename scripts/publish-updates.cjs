const fs = require('node:fs');
const path = require('node:path');
const { execSync } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const ENV_FILE = path.join(ROOT, '.env.update');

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

function main() {
  console.log('\n========== ÉCOLE JENNATE ==========\n');

  if (!fs.existsSync(ENV_FILE)) {
    throw new Error('.env.update introuvable.');
  }

  const env = parseEnv(fs.readFileSync(ENV_FILE, 'utf8'));

  if (!env.GH_TOKEN) {
    throw new Error('GH_TOKEN manquant dans .env.update.');
  }

  if (env.GH_OWNER !== 'marsifouad-art' ||
      env.GH_REPO !== 'ecole-jennate') {
    throw new Error('Configuration GitHub incorrecte.');
  }

  const packageJson = JSON.parse(
    fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')
  );

  console.log(`Version à publier : ${packageJson.version}`);
  console.log(`Repository : ${env.GH_OWNER}/${env.GH_REPO}`);

  process.env.GH_TOKEN = env.GH_TOKEN;

  console.log('\n[1/2] Construction de l’application...\n');

  execSync('npm run build', {
    cwd: ROOT,
    stdio: 'inherit'
  });

  console.log('\n[2/2] Publication sur GitHub Releases...\n');

  execSync('npx electron-builder --win nsis --publish always', {
    cwd: ROOT,
    stdio: 'inherit',
    env: process.env
  });

  console.log('\n======================================');
  console.log('PUBLICATION TERMINÉE AVEC SUCCÈS');
  console.log('======================================\n');
}

try {
  main();
} catch (error) {
  console.error('\nERREUR DE PUBLICATION :');
  console.error(error.message);
  process.exitCode = 1;
}