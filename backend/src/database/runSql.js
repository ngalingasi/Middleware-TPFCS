// ┌──────────────────────────────────────────────────────────────────────────┐
// │ ALHAMDULLILAH - KASSAM MUSTAPHA - 11/12/2026
// │ Runs migration SQL on MySQL and MariaDB, and creates the first users once
// └──────────────────────────────────────────────────────────────────────────┘

// "column already exists", "index already exists", "primary key already exists"
const ALREADY_THERE = new Set([1060, 1061, 1068]);

// splits at semicolons that are not inside a string or a comment
function splitStatements(sql) {
  const statements = [];
  let current = '';
  for (let i = 0; i < sql.length; i++) {
    const c = sql[i];
    if (c === '-' && sql[i + 1] === '-' && /\s/.test(sql[i + 2] || ' ')) {
      const end = sql.indexOf('\n', i);
      i = end === -1 ? sql.length : end;
      current += '\n';
    } else if (c === '/' && sql[i + 1] === '*') {
      const end = sql.indexOf('*/', i + 2);
      i = end === -1 ? sql.length : end + 1;
    } else if (c === "'" || c === '"' || c === '`') {
      let j = i + 1;
      while (j < sql.length) {
        if (sql[j] === '\\' && c !== '`') j += 2;
        else if (sql[j] === c && sql[j + 1] === c) j += 2;
        else if (sql[j] === c) break;
        else j += 1;
      }
      current += sql.slice(i, j + 1);
      i = j;
    } else if (c === ';') {
      if (current.trim()) statements.push(current.trim());
      current = '';
    } else {
      current += c;
    }
  }
  if (current.trim()) statements.push(current.trim());
  return statements;
}

// MySQL has no "ADD COLUMN IF NOT EXISTS" (only MariaDB does), so the words are removed and
// the "already there" error is ignored instead. The same path runs on both databases.
async function runStatements(connection, sql) {
  for (const statement of splitStatements(sql)) {
    const alter = /^ALTER\s+TABLE/i.test(statement);
    const text = alter ? statement.replace(/\s+IF\s+NOT\s+EXISTS/gi, '') : statement;
    try {
      await connection.query(text);
    } catch (error) {
      if (alter && ALREADY_THERE.has(error.errno)) continue;
      error.message = `${error.message}\nFailing statement: ${text.slice(0, 300)}`;
      throw error;
    }
  }
}

// password: admin123. Only on a new installation (no users at all), so running a migration
// again never resets anyone's password or brings back a deleted account.
const DEFAULT_HASH = '$2b$10$1UYQtg.JL0Rodt0xfPCLfe3CkwuM0G9eMowrZrPJft039mGU0mcwW';
const DEFAULT_USERS = [
  ['admin', 'admin@gepg-bridge.local', 'System Administrator', 'ADMIN'],
  ['user1', 'user1@gepg-bridge.local', 'John Doe', 'USER'],
  ['viewer', 'viewer@gepg-bridge.local', 'Jane Viewer', 'VIEWER']
];

async function seedDefaultUsers(connection) {
  const [[row]] = await connection.query('SELECT COUNT(*) AS n FROM users');
  if (Number(row.n) > 0) return false;
  for (const [username, email, fullName, role] of DEFAULT_USERS) {
    await connection.query(
      "INSERT INTO users (username, email, password, full_name, role, status) VALUES (?, ?, ?, ?, ?, 'ACTIVE')",
      [username, email, DEFAULT_HASH, fullName, role]
    );
  }
  return true;
}

module.exports = { splitStatements, runStatements, seedDefaultUsers };
