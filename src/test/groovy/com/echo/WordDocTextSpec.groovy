package com.echo

import java.nio.charset.StandardCharsets
import java.nio.file.Files
import java.nio.file.Path
import java.util.zip.ZipEntry
import java.util.zip.ZipOutputStream

/**
 * Leonardo Story 7119: the text of a Word file (.docx) for the sepia file View -- paragraphs, tabs, line breaks, list
 * paragraphs, tables -- and the refusals: not a .docx, not a Word zip, an outside entity, too big.
 */
class WordDocTextSpec extends EchoSpockBaseSpec {

    static final String NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"'

    static String doc(String body) { '<?xml version="1.0" encoding="UTF-8"?><w:document ' + NS + '><w:body>' + body + '</w:body></w:document>' }

    static String text(String xml) { WordDocText.text(new ByteArrayInputStream(xml.getBytes(StandardCharsets.UTF_8))) }

    Path docx(String documentXml, String entryName = 'word/document.xml') {
        Path p = Files.createTempFile('wdt', '.docx')
        new ZipOutputStream(Files.newOutputStream(p)).withCloseable { z ->
            z.putNextEntry(new ZipEntry(entryName)); z.write(documentXml.getBytes(StandardCharsets.UTF_8)); z.closeEntry()
        }
        p
    }

    def "paragraphs end in a blank line"() {
        expect:
        text(doc('<w:p><w:r><w:t>One</w:t></w:r></w:p><w:p><w:r><w:t>Two</w:t></w:r></w:p>')) == 'One\n\nTwo'
    }

    def "runs join, a tab is a tab and a break a new line"() {
        expect:
        text(doc('<w:p><w:r><w:t xml:space="preserve">Owner: </w:t></w:r><w:r><w:tab/><w:t>Tony</w:t><w:br/><w:t>Next</w:t></w:r></w:p>')) ==
            'Owner: \tTony\nNext'
    }

    def "a list paragraph starts with a dash"() {
        expect:
        text(doc('<w:p><w:pPr><w:numPr><w:numId w:val="1"/></w:numPr></w:pPr><w:r><w:t>Ship</w:t></w:r></w:p><w:p><w:r><w:t>After</w:t></w:r></w:p>')) ==
            '- Ship\n\nAfter'
    }

    def "a table's cells are joined with a bar and its rows end their line"() {
        expect:
        text(doc('<w:tbl><w:tr><w:tc><w:p><w:r><w:t>Name</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>Role</w:t></w:r></w:p></w:tc></w:tr>' +
                 '<w:tr><w:tc><w:p><w:r><w:t>Ann</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>QA</w:t></w:r></w:p></w:tc></w:tr></w:tbl>')) ==
            'Name | Role\nAnn | QA'
    }

    def "entities in the text come out as characters"() {
        expect:
        text(doc('<w:p><w:r><w:t>A &amp; B &lt;C&gt;</w:t></w:r></w:p>')) == 'A & B <C>'
    }

    def "text outside w:t (instructions, deleted text markers) is left out"() {
        expect:
        text(doc('<w:p><w:r><w:instrText>PAGE</w:instrText><w:t>Kept</w:t></w:r></w:p>')) == 'Kept'
    }

    def "a file with an outside entity is refused, never read"() {
        given:
        String evil = '<?xml version="1.0"?><!DOCTYPE d [<!ENTITY x SYSTEM "file:///c:/windows/win.ini">]><w:document ' + NS +
            '><w:body><w:p><w:r><w:t>&x;</w:t></w:r></w:p></w:body></w:document>'

        when:
        text(evil)

        then:
        thrown(Exception)
    }

    def "extract reads word/document.xml from the zip"() {
        given:
        Path p = docx(doc('<w:p><w:r><w:t>From the zip</w:t></w:r></w:p>'))

        expect:
        WordDocText.extract(p) == 'From the zip'
    }

    def "a zip with no word/document.xml is not a Word document"() {
        given:
        Path p = docx('<x/>', 'other.xml')

        when:
        WordDocText.extract(p)

        then:
        thrown(IOException)
    }

    def "answer refuses a file that is not a .docx with 400"() {
        expect:
        WordDocText.answer(Path.of('C:/none.txt'), 'notes.txt').statusCode.value() == 400
        WordDocText.answer(Path.of('C:/none.doc'), 'old.doc').statusCode.value() == 400
    }

    def "answer gives the text as plain UTF-8, or 422 when the file cannot be read"() {
        given:
        Path good = docx(doc('<w:p><w:r><w:t>Hello</w:t></w:r></w:p>'))
        Path bad = Files.createTempFile('wdt', '.docx')
        Files.write(bad, 'not a zip'.getBytes(StandardCharsets.UTF_8))

        when:
        def ok = WordDocText.answer(good, 'Minutes.DOCX')
        def no = WordDocText.answer(bad, 'broken.docx')

        then:
        ok.statusCode.value() == 200
        ok.body == 'Hello'
        ok.headers.getContentType().toString().startsWith('text/plain')
        no.statusCode.value() == 422
    }

    def "a stream that runs past its cap is refused"() {
        given:
        def capped = new WordDocText.CappedStream(new ByteArrayInputStream(new byte[100]), 10)

        when:
        capped.readAllBytes()

        then:
        thrown(IOException)
    }
}
