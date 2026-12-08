package com.echo

// Story 7015 (Echo): GET /api/system/release-notes -- the notes shipped in Echo and the version before this one.

import org.spockframework.spring.SpringBean
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status

@WebMvcTest(ReleaseNotesController)
class ReleaseNotesControllerSpec extends EchoWebSpec {

    @SpringBean VersionHistory history = Mock()

    def "the release notes should answer 401 signed out"() {

        expect:
        mvc.perform(get('/api/system/release-notes')).andExpect(status().isUnauthorized())
    }

    def "the release notes should give the running version, the one before it and every version's notes"() {

        given:
        String current = VersionHistory.runningVersion(ReleaseNotes.load())

        when:
        def result = mvc.perform(asUser(get('/api/system/release-notes')))

        then:
        1 * history.previous(current) >> [version: '1.32.0', since: '']
        1 * history.since(current) >> '2026-12-08T10:00:00'
        result.andExpect(status().isOk())
              .andExpect(jsonPath('$.current').value(current))
              .andExpect(jsonPath('$.previous').value('1.32.0'))
              .andExpect(jsonPath('$.since').value('2026-12-08T10:00:00'))
              .andExpect(jsonPath('$.versions[0].version').value(current))
              .andExpect(jsonPath('$.versions[0].notes[0]').isString())
    }

    def "previous should be empty when this Echo has not been updated"() {

        when:
        def result = mvc.perform(asUser(get('/api/system/release-notes')))

        then:
        1 * history.previous(_) >> null
        1 * history.since(_) >> ''
        result.andExpect(status().isOk()).andExpect(jsonPath('$.previous').value(''))
    }
}
