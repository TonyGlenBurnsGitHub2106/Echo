package com.echo

import java.nio.file.Files
import java.nio.file.Path

import spock.lang.TempDir

/** Story 7012: Settings -> Start with Windows -- the recorded choice, the switch and the last start. */
class StartWithWindowsSpec extends EchoSpockBaseSpec {

    @TempDir Path home
    @TempDir Path startup

    /** Records the command instead of running PowerShell, and answers as the script would. */
    static class RecordingSwitch extends StartWithWindows {
        List<List<String>> ran = []
        Path startupDir
        String answer = 'Start with Windows is on'
        IOException failure
        RecordingSwitch(String home, Path startupDir) { super(home); this.startupDir = startupDir }
        @Override Path startupFolder() { startupDir }
        @Override String run(List<String> command) {
            ran << command
            if (failure) throw failure
            answer
        }
    }

    private RecordingSwitch sw() { new RecordingSwitch(home.toString(), startup) }

    private void install(String json) {
        Files.createDirectories(home.resolve('config'))
        Files.writeString(home.resolve('config/echo-install.json'), json)
    }

    private void withScript() {
        Files.createDirectories(home.resolve('scripts'))
        Files.writeString(home.resolve('scripts/Set-EchoAutoStart.ps1'), '# test')
    }

    def "it should count as on when nothing was ever chosen"() {

        given:
        install('{"port": 8770}')

        expect:
        sw().isOn()
    }

    def "it should count as on when Echo has no install record at all"() {

        expect:
        sw().isOn()
    }

    def "it should read the choice recorded in echo-install.json"() {

        given:
        install('{"port": 8770, "autoStart": false}')

        expect:
        !sw().isOn()
    }

    def "status should say whether the Startup shortcut is there"() {

        given:
        Files.writeString(startup.resolve('Echo.lnk'), 'lnk')

        when:
        Map<String, Object> s = sw().status()

        then:
        s.shortcut == true
        s.shortcutPath == startup.resolve('Echo.lnk').toString()
        s.canChange == false
    }

    def "status should give how the last start went and the end of the start log"() {

        given:
        Files.createDirectories(home.resolve('logs'))
        Files.writeString(home.resolve('logs/start-state.json'), '{"when":"2026-12-08T08:01:00","result":"database-down","sqlWaitSeconds":40}')
        Files.writeString(home.resolve('logs/start.log'), (1..30).collect { "line $it" }.join('\r\n'))

        when:
        Map<String, Object> s = sw().status()

        then:
        s.lastStart.result == 'database-down'
        s.lastStart.sqlWaitSeconds == 40
        s.startLog.size() == StartWithWindows.LOG_TAIL_LINES
        s.startLog.last() == 'line 30'
    }

    def "set should refuse when the script is not in the Echo folder"() {

        given:
        RecordingSwitch s = sw()

        when:
        s.set(false)

        then:
        thrown(StartWithWindows.ChangeRefusedException)
        s.ran.isEmpty()
    }

    def "set should run the script with -On or -Off and give back what it said"() {

        given:
        withScript()
        RecordingSwitch s = sw()
        s.answer = said

        when:
        Map<String, Object> out = s.set(on)

        then:
        s.ran.size() == 1
        s.ran[0].last() == flag
        s.ran[0].contains(home.resolve('scripts/Set-EchoAutoStart.ps1').toString())
        out.message == said

        where:
        on    | flag   | said
        true  | '-On'  | 'Start with Windows is on: made the Startup shortcut'
        false | '-Off' | 'Start with Windows is off: the Startup shortcut was put in the Recycle Bin'
    }

    def "set should refuse with the script's reason when the script fails"() {

        given:
        withScript()
        RecordingSwitch s = sw()
        s.failure = new IOException('Echo is not installed here yet')

        when:
        s.set(true)

        then:
        StartWithWindows.ChangeRefusedException ex = thrown()
        ex.message.contains('switched on')
        ex.message.contains('Echo is not installed here yet')
    }

    def "lastLine should keep only the script's last line"() {

        expect:
        StartWithWindows.lastLine('one\r\ntwo\r\n') == 'two'
        StartWithWindows.lastLine('') == ''
    }
}
