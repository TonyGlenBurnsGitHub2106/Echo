package com.echo

import org.spockframework.spring.SpringBean
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest
import org.springframework.http.MediaType

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status

/** Story 7050: Settings, Backups. */
@WebMvcTest(BackupController)
class BackupControllerSpec extends EchoWebSpec {

    @SpringBean EchoBackup backup = Mock()

    def "status should answer what the backup reports to a signed-in person"() {

        given:
        backup.status() >> [folder: 'C:\\OneDrive\\Echo Backups', passphraseSet: true, backups: []]

        expect:
        mvc.perform(asUser(get('/api/system/backup')))
            .andExpect(status().isOk())
            .andExpect(jsonPath('$.passphraseSet').value(true))
    }

    def "status should answer 401 when nobody is signed in"() {

        expect:
        mvc.perform(get('/api/system/backup')).andExpect(status().isUnauthorized())
    }

    def "save should pass only what was sent"() {

        when:
        def r = mvc.perform(asUser(put('/api/system/backup').contentType(MediaType.APPLICATION_JSON)
            .content('{"encrypt":false}')))

        then:
        1 * backup.saveSettings(null, false, null, null) >> [encrypt: false]
        r.andExpect(status().isOk()).andExpect(jsonPath('$.encrypt').value(false))
    }

    def "save should answer 400 with the reason when a choice is refused"() {

        given:
        backup.saveSettings(_, _, _, _) >> { throw new EchoBackup.BackupRefusedException('Use at least 12 characters for the passphrase.') }

        expect:
        mvc.perform(asUser(put('/api/system/backup').contentType(MediaType.APPLICATION_JSON).content('{"passphrase":"short"}')))
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath('$.error').value('Use at least 12 characters for the passphrase.'))
    }

    def "back up now should start a backup"() {

        when:
        def r = mvc.perform(asUser(post('/api/system/backup/run')))

        then:
        1 * backup.start('Back up now, in Settings') >> [running: true]
        r.andExpect(status().isOk()).andExpect(jsonPath('$.running').value(true))
    }

    def "back up now should answer 409 with the reason when it cannot run"() {

        given:
        backup.start(_) >> { throw new EchoBackup.BackupRefusedException('A backup is already running.') }

        expect:
        mvc.perform(asUser(post('/api/system/backup/run')))
            .andExpect(status().isConflict())
            .andExpect(jsonPath('$.error').value('A backup is already running.'))
    }

    def "back up now should start nothing when nobody is signed in"() {

        when:
        def r = mvc.perform(post('/api/system/backup/run'))

        then:
        0 * backup.start(_)
        r.andExpect(status().isUnauthorized())
    }
}
