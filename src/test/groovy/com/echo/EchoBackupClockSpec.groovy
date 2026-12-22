package com.echo

/** Story 7050: the daily check behind Echo's backups. */
class EchoBackupClockSpec extends EchoSpockBaseSpec {

    EchoBackup backup = Mock()
    ReadingNookService nook = Mock()
    EchoBackupClock clock = new EchoBackupClock(backup, nook, false)

    def "the check should do nothing when backups are switched off"() {

        given:
        backup.enabled() >> false

        when:
        String r = clock.check()

        then:
        r == 'off'
        0 * backup.runNow(_)
    }

    def "the check should do nothing when a backup from the last seven days exists"() {

        given:
        backup.enabled() >> true
        backup.due(_) >> false

        when:
        String r = clock.check()

        then:
        r == 'not due'
        0 * backup.runNow(_)
    }

    def "the check should make a backup when one is due"() {

        given:
        backup.enabled() >> true
        backup.due(_) >> true
        backup.refusal() >> null

        when:
        String r = clock.check()

        then:
        r == 'backed up'
        1 * backup.runNow({ it.contains('7 days') })
    }

    def "waiting for a passphrase should be said once, then stay quiet"() {

        given:
        backup.enabled() >> true
        backup.due(_) >> true
        backup.refusal() >> 'Choose a backup passphrase first'

        when:
        String r = clock.check()

        then:
        r == 'waiting for a passphrase'
        1 * backup.lastState() >> [:]
        1 * nook.write('notifications', 'Echo backups are waiting for a passphrase', { it.contains('Settings, Backups') }, 'Echo')
        1 * backup.mark('toldNeedsPassphrase', true)
        0 * backup.runNow(_)

        when:
        clock.check()

        then:
        1 * backup.lastState() >> [toldNeedsPassphrase: true]
        0 * nook.write(*_)
    }

    def "a check that throws should answer the error, never escape the clock"() {

        given:
        backup.enabled() >> { throw new IllegalStateException('folder gone') }

        expect:
        clock.check() == 'error: folder gone'
    }

    def "every check should first empty any staging copy left behind, even with backups off"() {

        given:
        backup.enabled() >> false

        when:
        clock.check()

        then:
        1 * backup.tidyStaging()
    }

    def "a failure while tidying should never stop the check"() {

        given:
        backup.tidyStaging() >> { throw new IllegalStateException('disk said no') }
        backup.enabled() >> true
        backup.due(_) >> false

        expect:
        clock.check() == 'not due'
    }
}
