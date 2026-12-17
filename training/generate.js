// Générateur de corpus d'entraînement : fabrique des centaines de petits projets étiquetés,
// vulnérables ET sains, dans 7 langages, avec plusieurs niveaux de détour (variable, double variable,
// fonction d'aide, autre fichier). Les noms changent à chaque exemple pour que ClawdTrust apprenne
// la structure d'une faille, pas des noms de variables.
//   node training/generate.js            → écrit training/corpus/genere/
//   node training/generate.js --graine 7 → autre série d'exemples (reproductible)
import fs from 'node:fs';
import path from 'node:path';

const OUT = path.join(path.dirname(new URL(import.meta.url).pathname), 'corpus', 'genere');
const iSeed = process.argv.indexOf('--graine');
let seed = iSeed > 0 ? Number(process.argv[iSeed + 1]) || 1 : 1;
const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const pick = a => a[Math.floor(rnd() * a.length)];
const VARS = ['saisie', 'valeur', 'entree', 'param', 'terme', 'cible', 'nomFichier', 'filtre', 'motCle', 'ident', 'donnee', 'choix', 'chemin', 'adresse', 'requete', 'item', 'champ', 'texte'];
const v = () => pick(VARS) + Math.floor(rnd() * 90 + 10);
const TABLES = ['clients', 'commandes', 'produits', 'factures', 'joueurs', 'scores', 'tickets'];

const TITLE = { sql: 'requête SQL', cmd: 'commande système', path: 'chemin de fichier', ssrf: 'SSRF', redirect: 'redirection', xss: 'XSS', deser: 'désérialisation', code: 'exécution de code' };

// Pour chaque langage : source utilisateur, gabarit de route, puis par type de faille [ligne vulnérable, ligne saine]
const LANGS = {
  js: {
    ext: 'js', cmt: '//', src: () => pick(['req.query.q', 'req.body.valeur', 'req.params.id', 'req.query.page']),
    wrap: (body, r) => `const express = require('express');\nconst router = express.Router();\n\nrouter.get('/${r}', requireAuth, async (req, res) => {\n${body}\n  res.json({ ok: true });\n});\nmodule.exports = router;\n`,
    assign: (a, b) => `  const ${a} = ${b};`,
    sinks: {
      sql: [x => `  const rows = await db.query("SELECT * FROM ${pick(TABLES)} WHERE nom = '" + ${x} + "'");`, x => `  const rows = await db.query('SELECT * FROM ${pick(TABLES)} WHERE nom = $1', [${x}]);`],
      cmd: [x => `  exec(\`ping -c 1 \${${x}}\`);`, x => `  execFile('ping', ['-c', '1', String(${x})]);`],
      path: [x => `  const contenu = fs.readFileSync('/srv/data/' + ${x});`, x => `  const contenu = fs.readFileSync(path.join('/srv/data', path.basename(${x})));`],
      ssrf: [x => `  const rep = await fetch(${x});`, x => `  const rep = await fetch(\`https://api.partenaire.com/items/\${encodeURIComponent(${x})}\`);`],
      redirect: [x => `  return res.redirect(${x});`, x => `  return res.redirect('/accueil');`],
    },
  },
  py: {
    ext: 'py', cmt: '#', src: () => pick(['request.args.get("q")', 'request.form["valeur"]', 'request.args.get("page")', 'request.json["id"]']),
    wrap: (body, r) => `from flask import Flask, request, jsonify\nfrom flask_login import login_required\nimport os, subprocess, pickle, json, requests, ast\napp = Flask(__name__)\n\n@app.route("/${r}")\n@login_required\ndef vue_${r.replace(/\W/g, '_')}():\n${body}\n    return jsonify(ok=True)\n`,
    assign: (a, b) => `    ${a} = ${b}`,
    sinks: {
      sql: [x => `    cur.execute(f"SELECT * FROM ${pick(TABLES)} WHERE nom = '{${x}}'")`, x => `    cur.execute("SELECT * FROM ${pick(TABLES)} WHERE nom = %s", (${x},))`],
      cmd: [x => `    os.system("ping -c 1 " + ${x})`, x => `    subprocess.run(["ping", "-c", "1", ${x}])`],
      path: [x => `    contenu = open("/srv/data/" + ${x}).read()`, x => `    contenu = open(os.path.join("/srv/data", os.path.basename(${x}))).read()`],
      ssrf: [x => `    rep = requests.get(${x})`, x => `    rep = requests.get("https://api.partenaire.com/items/" + quote(${x}))`],
      deser: [x => `    objet = pickle.loads(${x})`, x => `    objet = json.loads(${x})`],
      code: [x => `    resultat = eval(${x})`, x => `    resultat = ast.literal_eval(${x})`],
    },
  },
  php: {
    ext: 'php', cmt: '//', src: () => pick(['$_GET["q"]', '$_POST["valeur"]', '$_GET["page"]', '$_REQUEST["id"]']),
    wrap: body => `<?php\nrequire_once 'auth.php';\nexigerConnexion();\n${body}\n`,
    assign: (a, b) => `$${a} = ${b};`,
    ref: a => `$${a}`,
    sinks: {
      sql: [x => `$res = mysqli_query($db, "SELECT * FROM ${pick(TABLES)} WHERE nom = '" . ${x} . "'");`, x => `$stmt = $db->prepare("SELECT * FROM ${pick(TABLES)} WHERE nom = ?"); $stmt->bind_param("s", ${x});`],
      cmd: [x => `$sortie = shell_exec("ping -c 1 " . ${x});`, x => `$sortie = shell_exec("ping -c 1 " . escapeshellarg(${x}));`],
      path: [x => `include(${x} . ".php");`, x => `include(__DIR__ . "/pages/" . basename(${x}) . ".php");`],
      xss: [x => `echo "Résultat : " . ${x};`, x => `echo "Résultat : " . htmlspecialchars(${x});`],
    },
  },
  go: {
    ext: 'go', cmt: '//', src: () => pick(['r.URL.Query().Get("q")', 'r.FormValue("valeur")', 'r.URL.Query().Get("page")']),
    wrap: (body, r) => `package api\n\nfunc ${r.replace(/\W/g, '')}Handler(w http.ResponseWriter, r *http.Request) {\n${body}\n\tw.WriteHeader(200)\n}\n`,
    assign: (a, b) => `\t${a} := ${b}`,
    sinks: {
      sql: [x => `\trows, _ := db.Query("SELECT * FROM ${pick(TABLES)} WHERE nom = '" + ${x} + "'")\n\t_ = rows`, x => `\trows, _ := db.Query("SELECT * FROM ${pick(TABLES)} WHERE nom = $1", ${x})\n\t_ = rows`],
      cmd: [x => `\texec.Command("sh", "-c", "ping -c 1 " + ${x}).Run()`, x => `\texec.Command("ping", "-c", "1", ${x}).Run()`],
      path: [x => `\tdata, _ := ioutil.ReadFile("/srv/data/" + ${x})\n\t_ = data`, x => `\tdata, _ := ioutil.ReadFile("/srv/data/" + filepath.Base(${x}))\n\t_ = data`],
    },
  },
};

function render(L, kind, depth, safe) {
  const lang = LANGS[L];
  const ref = lang.ref || (a => a);
  const lines = [];
  let cur = lang.src();
  for (let d = 0; d < depth; d++) { const n = v(); lines.push(lang.assign(n, d === 0 ? cur : ref(cur))); cur = n; }
  const sinkLine = lang.sinks[kind][safe ? 1 : 0](depth ? ref(cur) : cur);
  const marked = safe ? sinkLine : sinkLine.split('\n').map((l, i) => (i === 0 ? `${l} ${lang.cmt} VULN:${kind === 'redirect' ? 'logique' : kind === 'code' ? 'cmd' : kind}` : l)).join('\n');
  return lang.wrap([...lines, marked].join('\n'), `${kind}${Math.floor(rnd() * 900 + 100)}`);
}

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
let n = 0;
const write = (name, L, kind, safe, body) => {
  const lang = LANGS[L];
  const head = [`${lang.cmt} CHEMIN: src/${L}/${name}.${lang.ext}`, `${lang.cmt} ATTENDU: ${safe ? 'rien' : TITLE[kind]}`].join('\n');
  const text = L === 'php' ? body.replace('<?php\n', `<?php\n${head}\n`) : `${head}\n${body}`;
  fs.writeFileSync(path.join(OUT, `${name}.${lang.ext}`), text); n++;
};
for (const [L, lang] of Object.entries(LANGS)) {
  for (const kind of Object.keys(lang.sinks)) {
    for (const depth of [0, 1, 2]) write(`${L}-${kind}-niveau${depth}`, L, kind, false, render(L, kind, depth, false));
    for (const depth of [0, 1]) write(`${L}-${kind}-sain${depth}`, L, kind, true, render(L, kind, depth, true));
  }
}

// Projets à plusieurs fichiers : la donnée traverse un fichier d'aide avant d'arriver au sink
const MULTI = {
  js: {
    helper: (fn, p, kind) => `export async function ${fn}(${p}) {\n${{ sql: `  return db.query("SELECT * FROM ${pick(TABLES)} WHERE ref = '" + ${p} + "'"); // VULN:sql`, cmd: `  return exec(\`convert \${${p}} out.png\`); // VULN:cmd`, path: `  return fs.readFileSync('/srv/exports/' + ${p}); // VULN:path` }[kind]}\n}\n`,
    safeHelper: (fn, p, kind) => `export async function ${fn}(${p}) {\n${{ sql: `  return db.query('SELECT * FROM ${pick(TABLES)} WHERE ref = $1', [${p}]);`, cmd: `  return execFile('convert', [String(${p}), 'out.png']);`, path: `  return fs.readFileSync(path.join('/srv/exports', path.basename(${p})));` }[kind]}\n}\n`,
    route: (fn, src) => `import { ${fn} } from './service';\nrouter.get('/rapport', requireAuth, async (req, res) => {\n  const choix = ${src};\n  res.json(await ${fn}(choix));\n});\n`,
    src: () => pick(['req.query.ref', 'req.body.ref', 'req.params.ref']), ext: 'js',
  },
  py: {
    helper: (fn, p, kind) => `def ${fn}(${p}):\n${{ sql: `    return cur.execute(f"SELECT * FROM ${pick(TABLES)} WHERE ref = '{${p}}'")  # VULN:sql`, cmd: `    return os.system("convert " + ${p} + " out.png")  # VULN:cmd`, path: `    return open("/srv/exports/" + ${p}).read()  # VULN:path` }[kind]}\n`,
    safeHelper: (fn, p, kind) => `def ${fn}(${p}):\n${{ sql: `    return cur.execute("SELECT * FROM ${pick(TABLES)} WHERE ref = %s", (${p},))`, cmd: `    return subprocess.run(["convert", ${p}, "out.png"])`, path: `    return open(os.path.join("/srv/exports", os.path.basename(${p}))).read()` }[kind]}\n`,
    route: (fn, src) => `from service import ${fn}\n\n@app.route("/rapport")\n@login_required\ndef rapport():\n    choix = ${src}\n    return jsonify(${fn}(choix))\n`,
    src: () => pick(['request.args.get("ref")', 'request.form["ref"]']), ext: 'py',
  },
};
for (const [L, m] of Object.entries(MULTI)) for (const kind of ['sql', 'cmd', 'path']) for (const safe of [false, true]) {
  const dir = path.join(OUT, `${L}-${kind}-${safe ? 'sain' : 'entre-fichiers'}.projet`);
  fs.mkdirSync(dir, { recursive: true });
  const fn = pick(['genererRapport', 'exporterDonnees', 'chargerFiche', 'traiterDemande', 'construireExport']) + Math.floor(rnd() * 90 + 10);
  const p = pick(['reference', 'identifiant', 'nomFichier', 'code']);
  fs.writeFileSync(path.join(dir, `service.${m.ext}`), (safe ? m.safeHelper : m.helper)(L === 'py' ? fn.replace(/[A-Z]/g, c => '_' + c.toLowerCase()) : fn, p, kind));
  fs.writeFileSync(path.join(dir, `routes.${m.ext}`), m.route(L === 'py' ? fn.replace(/[A-Z]/g, c => '_' + c.toLowerCase()) : fn, m.src()));
  fs.writeFileSync(path.join(dir, 'ATTENDU.txt'), safe ? 'ATTENDU: rien\n' : `ATTENDU: entre fichiers : donnée utilisateur → ${TITLE[kind]}\n`);
  n++;
}
console.log(`${n} exemples générés dans ${path.relative(process.cwd(), OUT)}`);
