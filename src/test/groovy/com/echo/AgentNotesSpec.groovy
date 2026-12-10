package com.echo

import spock.lang.Unroll

/** Story 7048 (Echo): the notes for Rex that travel inside the program, one per version. */
class AgentNotesSpec extends EchoSpockBaseSpec {

    def "parse should read each version's Markdown, newest first, skipping the comment at the top"() {

        given:
        String text = '''# Notes for Rex
<!-- ## 9.9.9
not a note -->
## 1.48.0
None.
## 1.49.0

**New skill.** Re-run the installer.
- one
'''

        when:
        List<AgentNotes.Note> notes = AgentNotes.parse(text)

        then:
        notes*.version() == ['1.49.0', '1.48.0']
        notes[0].body() == '**New skill.** Re-run the installer.\n- one'
        !notes[0].none()
        notes[1].none()
    }

    @Unroll
    def "due should give #expected when moving from #previous to #current"() {

        given:
        List<AgentNotes.Note> notes = AgentNotes.parse('## 1.47.0\na\n## 1.48.0\nb\n## 1.49.0\nc\n## 1.50.0\nd\n')

        expect:
        AgentNotes.due(notes, previous, current)*.version() == expected

        where:
        previous | current  || expected
        '1.47.0' | '1.49.0' || ['1.48.0', '1.49.0']
        '1.48.0' | '1.49.0' || ['1.49.0']
        null     | '1.49.0' || ['1.49.0']
        '1.49.0' | '1.49.0' || []
    }

    def "the notes shipped in Echo should have a section for the version in pom.xml (the policy)"() {

        given:
        String pom = new File('pom.xml').text
        String version = (pom =~ /(?s)<artifactId>echo<\/artifactId>.*?<version>([0-9.]+)<\/version>/)[0][1]

        when:
        List<AgentNotes.Note> notes = AgentNotes.load()

        then:
        notes*.version().contains(version)
        notes.every { !it.body().isBlank() }
        notes*.version().toUnique().size() == notes.size()
    }
}
