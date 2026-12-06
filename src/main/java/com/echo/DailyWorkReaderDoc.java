package com.echo;

import com.echo.DailyWorkModels.Entry;
import com.echo.DailyWorkModels.Item;
import com.echo.DailyWorkModels.Note;
import com.echo.DailyWorkModels.WebLink;

import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.function.Function;

/**
 * Story 6958 (Echo notes, step 2 of SPIKE 6952): one Daily Work story as ONE document for the Reader.
 * Tony (2026-12-05): "Ok. Let's do 1 and 2." Step 2 = "A Read button on a story opens it as one document:
 * title, details, checklist and notes, with Listen, highlights and your place kept."
 *
 * The document is markdown. The notes, item details and What I did go in as they were written (their own
 * bullets and bold included); everything Echo adds around them (titles, labels, item names) is escaped so it
 * cannot turn into formatting by accident. Done notes ("Done: item") are left out: the checklist already says
 * when each item was done.
 */
public final class DailyWorkReaderDoc {

    private static final DateTimeFormatter DAY = DateTimeFormatter.ofPattern("MM/dd/yyyy", Locale.US);
    private static final DateTimeFormatter TIME = DateTimeFormatter.ofPattern("h:mm a", Locale.US);
    private static final String INDENT = "    ";

    private DailyWorkReaderDoc() { }

    /** The title the Reader shows on its bar: "W-142 Fix the claims export". */
    public static String title(Entry e) {
        return e.number() + " " + titleText(e);
    }

    /**
     * The whole story. {@code fullDetail} gives an item's whole detail when the list read cut it short
     * (itemId to text, or null to keep what the list had).
     */
    public static String markdown(Entry e, Function<Integer, String> fullDetail) {
        StringBuilder md = new StringBuilder();
        md.append("# ").append(e.number()).append(": ").append(escape(titleText(e))).append("\n\n");

        List<String> facts = new ArrayList<>();
        if (e.workDate() != null) facts.add(fact("Started", day(e.workDate().toLocalDate()) + ", " + TIME.format(e.workDate())));
        String who = e.contacts() == null ? "" : String.join(", ", e.contacts().stream().map(c -> c.name()).toList());
        if (!who.isBlank()) facts.add(fact("Who for", who));
        if (notBlank(e.teamName())) facts.add(fact("Team", e.teamName()));
        if (notBlank(e.kindName())) facts.add(fact("Kind of work", e.kindName()));
        if (notBlank(e.storyRef())) facts.add(fact("Jira", e.storyRef()));
        facts.add(fact("Status", e.resolved()
            ? "Resolved " + day(e.resolvedDate().toLocalDate()) + (notBlank(e.resolution()) ? ": " + e.resolution() : "")
            : "Open"));
        if (e.followUp()) facts.add(fact("Needs a follow-up", "Yes"));
        md.append(String.join("  \n", facts)).append("\n\n");

        if (notBlank(e.workDone())) md.append("## What I did\n\n").append(e.workDone().trim()).append("\n\n");

        List<Item> items = e.items() == null ? List.of() : e.items();
        if (!items.isEmpty()) {
            // Story 6981: the heading says Action Items (was Checklist)
            md.append("## Action Items\n\n");
            checklist(md, items, null, 0, fullDetail);
            md.append("\n");
        }

        List<Note> notes = e.noteItems() == null ? List.of()
            : e.noteItems().stream().filter(n -> notBlank(n.text()) && !isDoneNote(n))
                .sorted(Comparator.comparing(Note::noteDate, Comparator.nullsFirst(Comparator.naturalOrder()))
                    .thenComparing(Note::id))
                .toList();
        if (!notes.isEmpty()) {
            md.append("## Notes\n\n");
            for (Note n : notes) {
                md.append("### ").append(n.noteDate() == null ? "Undated" : day(n.noteDate()));
                if (notBlank(n.label())) md.append(": ").append(escape(n.label().trim()));
                if (n.itemId() != null) md.append(" (on ").append(escape(notBlank(n.itemTitle()) ? n.itemTitle() : "an item")).append(")");
                md.append("\n\n").append(n.text().trim()).append("\n\n");
            }
        }

        if (notBlank(e.notes())) md.append("## Story notes\n\n").append(e.notes().trim()).append("\n\n");

        List<WebLink> links = e.webLinks() == null ? List.of() : e.webLinks();
        if (!links.isEmpty()) {
            md.append("## Links\n\n");
            for (WebLink l : links) {
                String name = notBlank(l.name()) ? l.name() : l.url();
                String url = l.url() == null ? "" : l.url().trim();
                if (url.matches("(?i)https?://[^<>\\s]+")) md.append("- [").append(escape(name)).append("](<").append(url).append(">)\n");
                else md.append("- ").append(escape(name)).append(name.equals(l.url()) ? "" : ": " + escape(url)).append("\n");
            }
            md.append("\n");
        }
        return md.toString().replaceAll("\n{3,}", "\n\n").trim() + "\n";
    }

    /**
     * Story 6959 (Tony, 2026-12-05: "I like that I can read all notes, but I should also be able to read single note
     * in the reader."): one note on its own, under its day and label, with the story it belongs to.
     */
    public static String noteMarkdown(Entry e, Note n) {
        StringBuilder md = new StringBuilder();
        md.append("# ").append(n.noteDate() == null ? "Undated note" : day(n.noteDate()));
        if (notBlank(n.label())) md.append(": ").append(escape(n.label().trim()));
        md.append("\n\n*").append(e.number()).append(": ").append(escape(titleText(e)));
        if (n.itemId() != null) md.append(", on ").append(escape(notBlank(n.itemTitle()) ? n.itemTitle() : "an item"));
        md.append("*\n\n").append(n.text() == null ? "" : n.text().trim()).append("\n");
        return md.toString();
    }

    /** The Reader's title for one note: its label, else its day, with the story number. */
    public static String noteTitle(Entry e, Note n) {
        return e.number() + " " + (notBlank(n.label()) ? n.label().trim()
            : "note of " + (n.noteDate() == null ? "no day" : day(n.noteDate())));
    }

    private static void checklist(StringBuilder md, List<Item> all, Integer parentId, int depth,
                                  Function<Integer, String> fullDetail) {
        List<Item> kids = all.stream()
            .filter(i -> parentId == null ? i.parentId() == null : parentId.equals(i.parentId()))
            .sorted(Comparator.comparingInt(Item::sortOrder).thenComparingInt(Item::id))
            .toList();
        String pad = INDENT.repeat(depth);
        for (Item i : kids) {
            md.append(pad).append("- ").append(escape(i.title())).append(" *(").append(state(i)).append(")*\n");
            String detail = i.detail();
            if (i.detailCut() && fullDetail != null) {
                String whole = fullDetail.apply(i.id());
                if (whole != null) detail = whole;
            }
            if (notBlank(detail)) {
                md.append("\n");
                for (String line : detail.trim().split("\\r?\\n", -1))
                    md.append(line.isBlank() ? "" : pad + INDENT + line).append("\n");
                md.append("\n");
            }
            if (depth < 20) checklist(md, all, i.id(), depth + 1, fullDetail);
        }
    }

    private static String state(Item i) {
        String s = i.status() == null ? "open" : i.status();
        return switch (s) {
            case "done" -> "done" + (i.completedDate() != null ? " " + day(i.completedDate().toLocalDate()) : "");
            case "skipped" -> "skipped";
            case "inprogress" -> "in progress";
            case "blocked" -> "blocked";
            default -> "open" + (i.dueDate() != null ? ", due " + day(i.dueDate()) : "");
        };
    }

    private static boolean isDoneNote(Note n) {
        return n.itemId() != null && n.text() != null && n.text().startsWith("Done: ");
    }

    private static String titleText(Entry e) {
        if (notBlank(e.title())) return e.title().trim();
        if (notBlank(e.workDone())) {
            for (String line : e.workDone().split("\\r?\\n")) if (!line.isBlank()) return line.trim();
        }
        return "(no title)";
    }

    private static String fact(String label, String value) {
        return "**" + label + ":** " + escape(value);
    }

    private static String day(LocalDate d) { return DAY.format(d); }

    private static boolean notBlank(String s) { return s != null && !s.isBlank(); }

    /** Text Echo puts around the notes: never formatting, never HTML. */
    static String escape(String s) {
        if (s == null) return "";
        StringBuilder out = new StringBuilder(s.length() + 8);
        for (char c : s.replace('\n', ' ').replace('\r', ' ').toCharArray()) {
            if ("\\`*_[]<>#|~".indexOf(c) >= 0) out.append('\\');
            out.append(c);
        }
        return out.toString();
    }
}
