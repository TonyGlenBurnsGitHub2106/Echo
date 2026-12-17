package com.echo;

import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;

import javax.xml.stream.XMLInputFactory;
import javax.xml.stream.XMLStreamConstants;
import javax.xml.stream.XMLStreamException;
import javax.xml.stream.XMLStreamReader;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Path;
import java.util.Locale;
import java.util.Map;
import java.util.zip.ZipEntry;
import java.util.zip.ZipFile;

/**
 * Leonardo Story 7119 (Echo, Story 5653): the readable text of a Word file (.docx), so the one sepia file View
 * (files/file-viewer.js) can show it. Tony (2026-12-17): "How come the .docx does not have a view link on it?" Leonardo
 * reads a Word file from its extracted text (its Story 6820, with Apache POI); Echo does the same with what Java already
 * has -- a .docx is a zip holding word/document.xml -- so no new library comes in. Paragraphs end in a blank line, a
 * line break is a new line, a tab a tab, table cells are joined with " | " and rows end their line, a list paragraph
 * starts "- ". Nothing in the file runs; DTDs and outside entities are refused. The old binary .doc is not read.
 *
 * Every file door (Daily Work, Reviews, Meetings) answers GET .../files/{fileId}/plain through {@link #answer}.
 */
public final class WordDocText {

    private WordDocText() { }

    static final String W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
    static final long MAX_XML_BYTES = 64L * 1024 * 1024;   // word/document.xml unpacked, at most (a zip bomb stops here)
    static final int MAX_CHARS = 2 * 1024 * 1024;          // the text handed back, at most

    /** True for a file this class can read (by its name). */
    public static boolean readable(String fileName) {
        return fileName != null && fileName.toLowerCase(Locale.ROOT).endsWith(".docx");
    }

    /** The answer a file door gives for GET .../plain: the text as UTF-8 plain text, or a 400 for a file it cannot read. */
    public static ResponseEntity<?> answer(Path file, String fileName) {
        if (!readable(fileName)) return ResponseEntity.badRequest().body(Map.of("error", "Only a Word file (.docx) has its text read here."));
        try {
            String text = extract(file);
            return ResponseEntity.ok().contentType(new MediaType("text", "plain", StandardCharsets.UTF_8)).body(text);
        } catch (IOException | XMLStreamException | RuntimeException ex) {
            return ResponseEntity.unprocessableEntity().body(Map.of("error", "Echo could not read the text of that Word file. Download it to open it."));
        }
    }

    /** The text of a .docx file. */
    public static String extract(Path file) throws IOException, XMLStreamException {
        try (ZipFile zip = new ZipFile(file.toFile())) {
            ZipEntry e = zip.getEntry("word/document.xml");
            if (e == null) throw new IOException("Not a Word document: it has no word/document.xml.");
            try (InputStream in = new CappedStream(zip.getInputStream(e), MAX_XML_BYTES)) {
                return text(in);
            }
        }
    }

    /** Walks word/document.xml. Package-visible for the specs. */
    static String text(InputStream xml) throws XMLStreamException {
        XMLInputFactory f = XMLInputFactory.newFactory();
        f.setProperty(XMLInputFactory.SUPPORT_DTD, false);
        f.setProperty(XMLInputFactory.IS_SUPPORTING_EXTERNAL_ENTITIES, false);
        XMLStreamReader r = f.createXMLStreamReader(xml);
        StringBuilder out = new StringBuilder();
        StringBuilder para = new StringBuilder();
        int cellDepth = 0;
        boolean inText = false, listPara = false;
        try {
            while (r.hasNext() && out.length() < MAX_CHARS) {
                int ev = r.next();
                if (ev == XMLStreamConstants.START_ELEMENT && W.equals(r.getNamespaceURI())) {
                    switch (r.getLocalName()) {
                        case "p" -> { para.setLength(0); listPara = false; }
                        case "numPr" -> listPara = true;
                        case "t" -> inText = true;
                        case "tab" -> para.append('\t');
                        case "br", "cr" -> para.append('\n');
                        case "tc" -> cellDepth++;
                        default -> { }
                    }
                } else if (ev == XMLStreamConstants.CHARACTERS || ev == XMLStreamConstants.CDATA) {
                    if (inText) para.append(r.getText());
                } else if (ev == XMLStreamConstants.END_ELEMENT && W.equals(r.getNamespaceURI())) {
                    switch (r.getLocalName()) {
                        case "t" -> inText = false;
                        case "p" -> {
                            String p = para.toString();
                            if (cellDepth > 0) {
                                if (!p.isBlank()) out.append(p.strip()).append(' ');
                            } else {
                                if (listPara && !p.isBlank()) out.append("- ");
                                out.append(p.stripTrailing()).append("\n\n");
                            }
                            para.setLength(0);
                        }
                        case "tc" -> { cellDepth = Math.max(0, cellDepth - 1); trimEnd(out); out.append(" | "); }
                        case "tr" -> { trimEnd(out); if (out.toString().endsWith(" |")) out.setLength(out.length() - 2); out.append('\n'); }
                        case "tbl" -> out.append('\n');
                        default -> { }
                    }
                }
            }
        } finally {
            r.close();
        }
        String s = out.toString().replaceAll("\n{3,}", "\n\n").strip();
        return s.length() > MAX_CHARS ? s.substring(0, MAX_CHARS) : s;
    }

    private static void trimEnd(StringBuilder b) {
        while (b.length() > 0 && b.charAt(b.length() - 1) == ' ') b.setLength(b.length() - 1);
    }

    /** Refuses to read past a limit (a zip that unpacks to far more than it says). */
    static final class CappedStream extends InputStream {
        private final InputStream in;
        private long left;

        CappedStream(InputStream in, long max) { this.in = in; this.left = max; }

        @Override
        public int read() throws IOException {
            if (left <= 0) throw new IOException("That Word file is too big to read here.");
            int b = in.read();
            if (b >= 0) left--;
            return b;
        }

        @Override
        public int read(byte[] buf, int off, int len) throws IOException {
            if (left <= 0) throw new IOException("That Word file is too big to read here.");
            int n = in.read(buf, off, (int) Math.min(len, left));
            if (n > 0) left -= n;
            return n;
        }

        @Override
        public void close() throws IOException { in.close(); }
    }
}
