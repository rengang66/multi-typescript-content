-- SQLite FTS5 全文检索（幂等脚本，可重复执行）
-- 使用独立 FTS 表 + 触发器与 Content 表同步，避免 external content 的 rowid 约束。

CREATE VIRTUAL TABLE IF NOT EXISTS content_fts USING fts5(
  contentId UNINDEXED,
  title,
  summary,
  body,
  tokenize = 'unicode61'
);

DROP TRIGGER IF EXISTS content_fts_ai;
DROP TRIGGER IF EXISTS content_fts_au;
DROP TRIGGER IF EXISTS content_fts_ad;

CREATE TRIGGER content_fts_ai AFTER INSERT ON Content BEGIN
  INSERT INTO content_fts (contentId, title, summary, body)
  VALUES (new.id, new.title, COALESCE(new.summary, ''), new.body);
END;

CREATE TRIGGER content_fts_au AFTER UPDATE OF title, summary, body ON Content BEGIN
  DELETE FROM content_fts WHERE contentId = old.id;
  INSERT INTO content_fts (contentId, title, summary, body)
  VALUES (new.id, new.title, COALESCE(new.summary, ''), new.body);
END;

CREATE TRIGGER content_fts_ad AFTER DELETE ON Content BEGIN
  DELETE FROM content_fts WHERE contentId = old.id;
END;

-- 首次执行时为存量数据补齐索引
INSERT INTO content_fts (contentId, title, summary, body)
SELECT c.id, c.title, COALESCE(c.summary, ''), c.body
FROM Content c
WHERE NOT EXISTS (SELECT 1 FROM content_fts f WHERE f.contentId = c.id);
