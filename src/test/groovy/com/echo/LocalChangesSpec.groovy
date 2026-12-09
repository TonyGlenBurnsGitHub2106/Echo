package com.echo

/** Story 7044 (Echo): reading git status --porcelain for the Settings warning. */
class LocalChangesSpec extends EchoSpockBaseSpec {

    def "parse should give each changed file its code and path"() {

        expect:
        LocalChanges.parse(' M scripts/Install-AgentSkills.ps1\n?? notes.txt\r\nM  agent-skills/leonardo-inbox/SKILL.md\n') ==
            [[code: 'M', path: 'scripts/Install-AgentSkills.ps1'], [code: '??', path: 'notes.txt'],
             [code: 'M', path: 'agent-skills/leonardo-inbox/SKILL.md']]
    }

    def "parse should give nothing for a clean folder"() {

        expect:
        LocalChanges.parse(text).isEmpty()

        where:
        text << ['', null, '\n']
    }

    def "status should say not available when the folder is not a git clone"() {

        given:
        LocalChanges lc = new LocalChanges(java.nio.file.Files.createTempDirectory('echo-lc-spec').toString())

        when:
        Map<String, Object> m = lc.status()

        then:
        m.available == false
        m.clean == true
        m.files == []
    }
}
