package com.echo

import java.nio.file.Files
import java.nio.file.Path

/** Story 7050: the encrypted file of an Echo backup. */
class BackupCipherSpec extends EchoSpockBaseSpec {

    Path dir = Files.createTempDirectory('echo-cipher-spec')

    private Path encrypt(byte[] plain, String pass) {
        Path f = dir.resolve('b.echobak')
        OutputStream out = BackupCipher.encrypting(Files.newOutputStream(f), pass)
        out.write(plain)
        out.close()
        return f
    }

    def "a backup should decrypt back to exactly what was written"() {

        given:
        byte[] plain = new byte[size]
        new Random(7050).nextBytes(plain)

        when:
        Path f = encrypt(plain, 'correct horse battery')
        byte[] back = BackupCipher.decrypting(f, 'correct horse battery').readAllBytes()

        then:
        back == plain

        where:
        size << [0, 1, 15, 16, 17, 70_000, 300_001]
    }

    def "the file should start with the header the restore script expects"() {

        when:
        byte[] all = Files.readAllBytes(encrypt('hello'.bytes, 'correct horse battery'))

        then:
        new String(all, 0, 8, 'US-ASCII') == 'ECHOBAK1'
        java.nio.ByteBuffer.wrap(all, 40, 4).order(java.nio.ByteOrder.LITTLE_ENDIAN).getInt() == 200_000
        all.length == 44 + 16 + 32
    }

    def "a wrong passphrase should be refused before anything is decrypted"() {

        given:
        Path f = encrypt('secret'.bytes, 'correct horse battery')

        when:
        BackupCipher.decrypting(f, 'wrong horse battery')

        then:
        BackupCipher.BadBackupException ex = thrown()
        ex.message.contains('Wrong passphrase')
    }

    def "a damaged file should be refused"() {

        given:
        Path f = encrypt(new byte[5000], 'correct horse battery')
        byte[] all = Files.readAllBytes(f)
        all[100] = (byte) (all[100] ^ 1)
        Files.write(f, all)

        when:
        BackupCipher.decrypting(f, 'correct horse battery')

        then:
        thrown(BackupCipher.BadBackupException)
    }

    def "a file that is not an encrypted backup should be refused by its header"() {

        given:
        Path f = dir.resolve('plain.zip')
        Files.write(f, new byte[200])

        when:
        BackupCipher.decrypting(f, 'correct horse battery')

        then:
        BackupCipher.BadBackupException ex = thrown()
        ex.message.contains('wrong header')
    }

    def "two backups of the same bytes should not look alike"() {

        expect:
        Files.readAllBytes(encrypt('same'.bytes, 'correct horse battery')) != Files.readAllBytes(encrypt('same'.bytes, 'correct horse battery'))
    }
}
