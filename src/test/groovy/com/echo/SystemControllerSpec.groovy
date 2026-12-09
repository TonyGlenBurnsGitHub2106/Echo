package com.echo

import java.sql.SQLException
import javax.sql.DataSource

import org.spockframework.spring.SpringBean
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder

import spock.lang.Unroll

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status

/** Story 5653: the open checks (config, demo status, health) and the signed-in About. */
@WebMvcTest(SystemController)
class SystemControllerSpec extends EchoWebSpec {

    @SpringBean DataSource ds = Mock()
    @SpringBean EchoUpdater updater = Mock()
    @SpringBean StartWithWindows startWithWindows = Mock()
    @SpringBean LocalChanges localChanges = Mock()

    // Story 7044: Settings warns of local changes in the Echo folder
    def "local-changes should answer what LocalChanges found when a person asks"() {

        given:
        localChanges.status() >> [available: true, clean: false, files: [[code: 'M', path: 'scripts/Install-AgentSkills.ps1']], message: '1 file']

        expect:
        mvc.perform(asUser(get('/api/system/local-changes')))
            .andExpect(status().isOk())
            .andExpect(jsonPath('$.clean').value(false))
            .andExpect(jsonPath('$.files[0].path').value('scripts/Install-AgentSkills.ps1'))
    }

    def "local-changes should answer 401 when nobody is signed in"() {

        expect:
        mvc.perform(get('/api/system/local-changes')).andExpect(status().isUnauthorized())
    }

    def "config should answer the idle minutes when nobody is signed in"() {

        expect:
        mvc.perform(get('/api/system/config'))
            .andExpect(status().isOk())
            .andExpect(jsonPath('$.sessionInactivityMinutes').value(0))
    }

    def "demo should answer demoEnabled false when nobody is signed in"() {

        expect:
        mvc.perform(get('/api/system/demo/status'))
            .andExpect(status().isOk())
            .andExpect(jsonPath('$.demoEnabled').value(false))
    }

    def "health should answer 503 database down when the database cannot be reached"() {

        given:
        ds.getConnection() >> { throw new SQLException('down') }

        expect:
        mvc.perform(get('/api/system/health'))
            .andExpect(status().isServiceUnavailable())
            .andExpect(jsonPath('$.ok').value(false))
            .andExpect(jsonPath('$.database').value('down'))
    }

    @Unroll
    def "about should answer #expectedStatus when #scenario"() {

        given:
        ds.getConnection() >> { throw new SQLException('down') }
        MockHttpServletRequestBuilder request = get('/api/system/about')
        if (caller == 'user') request = asUser(request)
        if (caller == 'service') request = asService(request)
        if (caller == 'wrong key') request = request.header('X-Echo-Key', 'wrong')
        if (caller == 'forged token') request = request.header('Authorization', 'Bearer not.a.jwt')
        if (caller == 'refresh token') request = request.header('Authorization', 'Bearer ' +
            jwt.issueRefresh(new AppUser(1, 'tony', 'tony', null, true, true, 0, null, 0)))

        expect:
        mvc.perform(request).andExpect(status().is(expectedStatus))

        where:
        scenario                                 | caller          || expectedStatus
        "nobody is signed in"                    | 'none'          || 401
        "a person is signed in"                  | 'user'          || 200
        "the service key is sent"                | 'service'       || 200
        "a wrong service key is sent"            | 'wrong key'     || 401
        "a forged token is sent"                 | 'forged token'  || 401
        "a refresh token is sent as an access one" | 'refresh token' || 401
    }

    def "about should name the app and report the database down when it cannot be reached"() {

        given:
        ds.getConnection() >> { throw new SQLException('down') }

        expect:
        mvc.perform(asUser(get('/api/system/about')))
            .andExpect(status().isOk())
            .andExpect(jsonPath('$.app').value('Echo'))
            .andExpect(jsonPath('$.databaseUp').value(false))
    }

    def "about should answer the Not signed in body when nobody is signed in"() {

        expect:
        mvc.perform(get('/api/system/about'))
            .andExpect(status().isUnauthorized())
            .andExpect(jsonPath('$.error').value('Not signed in'))
    }

    // ---- Story 5653: Update Echo ---------------------------------------------------------------

    def "about should name the running release when one was installed"() {

        given:
        ds.getConnection() >> { throw new SQLException('down') }
        updater.currentRelease() >> [tag: 'build-20261026-1500']

        expect:
        mvc.perform(asUser(get('/api/system/about')))
            .andExpect(status().isOk())
            .andExpect(jsonPath('$.release').value('build-20261026-1500'))
    }

    def "about should say built on this computer when no release was installed"() {

        given:
        ds.getConnection() >> { throw new SQLException('down') }
        updater.currentRelease() >> [:]

        expect:
        mvc.perform(asUser(get('/api/system/about')))
            .andExpect(jsonPath('$.release').value('built on this computer'))
    }

    def "update should answer 202 with the status when the update starts"() {

        when:
        def result = mvc.perform(asUser(post('/api/system/update')))

        then:
        1 * updater.start() >> [state: 'starting', running: true]
        result.andExpect(status().isAccepted())
            .andExpect(jsonPath('$.state').value('starting'))
    }

    def "update should answer 409 with the reason when the update is refused"() {

        given:
        updater.start() >> { throw new EchoUpdater.UpdateRefusedException('An update is already running. Wait for it to finish.') }

        expect:
        mvc.perform(asUser(post('/api/system/update')))
            .andExpect(status().isConflict())
            .andExpect(jsonPath('$.error').value('An update is already running. Wait for it to finish.'))
    }

    def "update should answer 401 and start nothing when nobody is signed in"() {

        when:
        def result = mvc.perform(post('/api/system/update'))

        then:
        0 * updater.start()
        result.andExpect(status().isUnauthorized())
    }

    def "update status should answer what the updater reports"() {

        given:
        updater.status() >> [state: 'done', message: 'Echo is updated.']

        expect:
        mvc.perform(asUser(get('/api/system/update/status')))
            .andExpect(status().isOk())
            .andExpect(jsonPath('$.state').value('done'))
    }

    def "update status should answer 401 when nobody is signed in"() {

        expect:
        mvc.perform(get('/api/system/update/status')).andExpect(status().isUnauthorized())
    }

    // ---- Story 7012: Settings -> Start with Windows ----

    def "start with windows should answer what the switch reports"() {

        given:
        startWithWindows.status() >> [on: true, shortcut: true, lastStart: [result: 'up']]

        expect:
        mvc.perform(asUser(get('/api/system/start-with-windows')))
            .andExpect(status().isOk())
            .andExpect(jsonPath('$.on').value(true))
            .andExpect(jsonPath('$.lastStart.result').value('up'))
    }

    def "start with windows should switch it off when asked"() {

        when:
        def result = mvc.perform(asUser(put('/api/system/start-with-windows')).contentType('application/json').content('{"on":false}'))

        then:
        1 * startWithWindows.set(false) >> [on: false, message: 'Start with Windows is off']
        result.andExpect(status().isOk()).andExpect(jsonPath('$.on').value(false))
    }

    def "start with windows should answer 400 and change nothing when on is not true or false"() {

        when:
        def result = mvc.perform(asUser(put('/api/system/start-with-windows')).contentType('application/json').content('{"on":"yes"}'))

        then:
        0 * startWithWindows.set(_)
        result.andExpect(status().isBadRequest())
    }

    def "start with windows should answer 409 with the reason when the change is refused"() {

        given:
        startWithWindows.set(true) >> { throw new StartWithWindows.ChangeRefusedException('Update Echo first.') }

        expect:
        mvc.perform(asUser(put('/api/system/start-with-windows')).contentType('application/json').content('{"on":true}'))
            .andExpect(status().isConflict())
            .andExpect(jsonPath('$.error').value('Update Echo first.'))
    }

    def "start with windows should answer 401 and change nothing when nobody is signed in"() {

        when:
        def read = mvc.perform(get('/api/system/start-with-windows'))
        def change = mvc.perform(put('/api/system/start-with-windows').contentType('application/json').content('{"on":false}'))

        then:
        0 * startWithWindows.set(_)
        read.andExpect(status().isUnauthorized())
        change.andExpect(status().isUnauthorized())
    }
}
