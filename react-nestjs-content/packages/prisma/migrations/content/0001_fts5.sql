-- content 模块 FTS5 全文检索（由 scripts/db-init.mjs 在 prisma db push 之后执行）
-- 说明：触发器与虚拟表使用 raw SQL 维护，应用层只做参数化查询。

CREATE VIRTUAL TABLE IF NOT EXISTS content_fts USING fts5(
  title, body, tags, content_id UNINDEXED, tokenize='unicode61'
);

CREATE TRIGGER IF NOT EXISTS content_ai AFTER INSERT ON Content BEGIN
  INSERT INTO content_fts(title, body, tags, content_id)
  VALUES (new.title, COALESCE(new.body, ''), '', new.id);
END;

CREATE TRIGGER IF NOT EXISTS content_au AFTER UPDATE ON Content BEGIN
  DELETE FROM content_fts WHERE content_id = old.id;
  INSERT INTO content_fts(title, body, tags, content_id)
  VALUES (new.title, COALESCE(new.body, ''), '', new.id);
END;

CREATE TRIGGER IF NOT EXISTS content_ad AFTER DELETE ON Content BEGIN
  DELETE FROM content_fts WHERE content_id = old.id;
END;

-- 首次初始化时回填历史数据（幂等：先清空再插入）
DELETE FROM content_fts;
INSERT INTO content_fts(title, body, tags, content_id)
SELECT title, COALESCE(body, ''), '', id FROM Content WHERE deletedAt IS NULL;
