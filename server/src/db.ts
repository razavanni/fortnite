import sql from 'mssql';
import type { SpriteState } from './epic.ts';
import { HttpError } from './fortnite-api.ts';

const SCHEMA = `
IF OBJECT_ID('dbo.locker', 'U') IS NULL CREATE TABLE dbo.locker (
  account_id NVARCHAR(64) NOT NULL PRIMARY KEY,
  display_name NVARCHAR(100) NOT NULL,
  owned NVARCHAR(MAX) NOT NULL, -- JSON array of lowercased cosmetic ids
  imported_at DATETIME2 NOT NULL DEFAULT SYSUTCDATETIME()
);
IF OBJECT_ID('dbo.sprite', 'U') IS NULL CREATE TABLE dbo.sprite (
  id NVARCHAR(100) NOT NULL PRIMARY KEY,
  season INT NOT NULL,
  code NVARCHAR(100) NOT NULL,
  variant NVARCHAR(10) NOT NULL,
  name NVARCHAR(200) NULL,
  variant_name NVARCHAR(50) NULL,
  found BIT NOT NULL DEFAULT 0,
  mastered BIT NOT NULL DEFAULT 0,
  image VARBINARY(MAX) NULL,
  image_type NVARCHAR(50) NULL,
  image_updated_at DATETIME2 NULL
);`;

let pool: Promise<sql.ConnectionPool> | undefined;

function db() {
  const connectionString = process.env.AZURE_SQL_CONNECTION_STRING;
  if (!connectionString) throw new HttpError(500, 'AZURE_SQL_CONNECTION_STRING is not set');
  pool ??= (async () => {
    // serverless Azure SQL auto-pauses; waking it can take ~a minute
    const config = { ...sql.ConnectionPool.parseConnectionString(connectionString), connectionTimeout: 60_000 };
    const p = await new sql.ConnectionPool(config).connect();
    await p.request().batch(SCHEMA);
    return p;
  })().catch((err) => {
    pool = undefined; // retry on the next request
    throw err;
  });
  return pool;
}

const request = async () => (await db()).request();

export async function getLocker() {
  const { recordset } = await (await request()).query(
    'SELECT TOP 1 display_name, owned, imported_at FROM dbo.locker ORDER BY imported_at DESC',
  );
  const row = recordset[0];
  return row ? { displayName: row.display_name, owned: JSON.parse(row.owned), importedAt: row.imported_at } : null;
}

export async function saveImport(accountId: string, displayName: string, owned: string[], sprites: SpriteState[]) {
  const tx = new sql.Transaction(await db());
  await tx.begin();
  try {
    await new sql.Request(tx)
      .input('id', accountId)
      .input('name', displayName)
      .input('owned', JSON.stringify(owned))
      .query(`MERGE dbo.locker AS t USING (SELECT @id AS account_id) AS s ON t.account_id = s.account_id
        WHEN MATCHED THEN UPDATE SET display_name = @name, owned = @owned, imported_at = SYSUTCDATETIME()
        WHEN NOT MATCHED THEN INSERT (account_id, display_name, owned) VALUES (@id, @name, @owned);`);
    // Epic only knows mastery; found stays a manual flag, but mastered implies found
    await new sql.Request(tx).input('json', JSON.stringify(sprites)).query(`MERGE dbo.sprite AS t
      USING OPENJSON(@json) WITH (id NVARCHAR(100), season INT, code NVARCHAR(100), variant NVARCHAR(10),
        variantName NVARCHAR(50), mastered BIT) AS s ON t.id = s.id
      WHEN MATCHED THEN UPDATE SET mastered = s.mastered, found = CASE WHEN s.mastered = 1 THEN 1 ELSE t.found END
      WHEN NOT MATCHED THEN INSERT (id, season, code, variant, variant_name, mastered, found)
        VALUES (s.id, s.season, s.code, s.variant, s.variantName, s.mastered, s.mastered);`);
    await tx.commit();
  } catch (err) {
    await tx.rollback();
    throw err;
  }
}

export async function listSprites() {
  const { recordset } = await (await request()).query(`SELECT id, season, code, variant, name, variant_name, found,
      mastered, DATEDIFF_BIG(ms, '1970-01-01', image_updated_at) AS image_version
    FROM dbo.sprite ORDER BY season DESC, code, variant`);
  return recordset.map((r) => ({
    id: r.id,
    season: r.season,
    code: r.code,
    variant: r.variant,
    name: r.name,
    variantName: r.variant_name,
    found: r.found,
    mastered: r.mastered,
    imageVersion: r.image_version === null ? null : Number(r.image_version),
  }));
}

export async function createSprite(s: { id: string; season: number; code: string; variant: string }) {
  await (await request())
    .input('id', s.id)
    .input('season', s.season)
    .input('code', s.code)
    .input('variant', s.variant)
    .query(`IF EXISTS (SELECT 1 FROM dbo.sprite WHERE id = @id) THROW 50409, 'Sprite already exists', 1;
      INSERT INTO dbo.sprite (id, season, code, variant) VALUES (@id, @season, @code, @variant)`)
    .catch((err) => {
      throw err.number === 50409 ? new HttpError(409, err.message) : err;
    });
}

export async function updateSprite(
  id: string,
  patch: { name?: string | null; variantName?: string | null; found?: boolean; mastered?: boolean },
) {
  const { rowsAffected } = await (await request())
    .input('id', id)
    .input('name', patch.name)
    .input('setName', patch.name !== undefined)
    .input('variantName', patch.variantName)
    .input('setVariantName', patch.variantName !== undefined)
    .input('found', patch.found ?? null)
    .input('mastered', patch.mastered ?? null)
    // the name belongs to the sprite, so it's shared by all its variants
    .query(`UPDATE s SET name = @name FROM dbo.sprite s
        JOIN dbo.sprite t ON t.season = s.season AND t.code = s.code WHERE t.id = @id AND @setName = 1;
      UPDATE dbo.sprite SET
        variant_name = CASE WHEN @setVariantName = 1 THEN @variantName ELSE variant_name END,
        mastered = COALESCE(@mastered, mastered),
        found = CASE WHEN COALESCE(@mastered, mastered) = 1 THEN 1 ELSE COALESCE(@found, found) END
      WHERE id = @id`);
  if (!rowsAffected.at(-1)) throw new HttpError(404, 'Sprite not found');
}

export async function deleteSprite(id: string) {
  await (await request()).input('id', id).query('DELETE FROM dbo.sprite WHERE id = @id');
}

export async function setSpriteImage(id: string, image: Buffer, type: string) {
  const { rowsAffected } = await (await request())
    .input('id', id)
    .input('image', sql.VarBinary(sql.MAX), image)
    .input('type', type)
    .query('UPDATE dbo.sprite SET image = @image, image_type = @type, image_updated_at = SYSUTCDATETIME() WHERE id = @id');
  if (!rowsAffected[0]) throw new HttpError(404, 'Sprite not found');
}

export async function getSpriteImage(id: string) {
  const { recordset } = await (await request())
    .input('id', id)
    .query('SELECT image, image_type FROM dbo.sprite WHERE id = @id AND image IS NOT NULL');
  return recordset[0] as { image: Buffer; image_type: string } | undefined;
}
