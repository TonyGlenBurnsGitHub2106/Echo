package com.echo;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

import javax.sql.DataSource;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

/**
 * Story 7047 (Echo, Story 5653): the nooks you add yourself, Leonardo's ReadingNookShelf table and its procs
 * (stp_ReadingNookShelf_List / _Get / _Save / _Delete, copied unchanged). Echo uses the key (the folder name),
 * the label, the description and the order; the other switches keep Leonardo's defaults (all on).
 */
@Repository
public class JdbcReadingNookShelfRepository {

    /** One added nook. */
    public record Shelf(int id, String key, String label, String description, int sortOrder) {
        static Shelf of(Map<String, Object> r) {
            return new Shelf(((Number) r.get("ReadingNookShelfID")).intValue(), (String) r.get("ShelfKey"),
                (String) r.get("ShelfLabel"), (String) r.get("Description"),
                r.get("SortOrder") instanceof Number n ? n.intValue() : 0);
        }
    }

    private final JdbcTemplate jdbc;

    public JdbcReadingNookShelfRepository(DataSource ds) { this.jdbc = new JdbcTemplate(ds); }

    public List<Shelf> listActive() {
        List<Shelf> out = new ArrayList<>();
        for (Map<String, Object> r : jdbc.queryForList("EXEC dbo.stp_ReadingNookShelf_List @prmActiveOnly = 1")) out.add(Shelf.of(r));
        return out;
    }

    public Shelf find(int id) {
        List<Map<String, Object>> rows = jdbc.queryForList("EXEC dbo.stp_ReadingNookShelf_Get ?, NULL", id);
        return rows.isEmpty() ? null : Shelf.of(rows.get(0));
    }

    /** Insert (id 0) or update. Answers the id; the proc's own sentence when it refuses. */
    public int save(int id, String key, String label, String description, int sortOrder, String modifiedBy) {
        List<Map<String, Object>> rows = jdbc.queryForList(
            "EXEC dbo.stp_ReadingNookShelf_Save ?, ?, ?, ?, ?, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, ?",
            id, key, label, description, sortOrder, modifiedBy);
        if (rows.isEmpty()) throw new IllegalStateException("The nook could not be saved.");
        Map<String, Object> r = rows.get(0);
        Object err = r.get("ErrorMessage");
        if (err != null && !err.toString().isBlank()) throw new IllegalArgumentException(err.toString());
        return ((Number) r.get("ReadingNookShelfID")).intValue();
    }

    public void delete(int id) { jdbc.update("EXEC dbo.stp_ReadingNookShelf_Delete ?", id); }
}
