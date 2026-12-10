package com.echo;

import javax.crypto.Cipher;
import javax.crypto.CipherInputStream;
import javax.crypto.CipherOutputStream;
import javax.crypto.Mac;
import javax.crypto.SecretKeyFactory;
import javax.crypto.spec.IvParameterSpec;
import javax.crypto.spec.PBEKeySpec;
import javax.crypto.spec.SecretKeySpec;
import java.io.FilterOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.Arrays;

/**
 * The encrypted file of an Echo backup (Story 7050). The same scheme as the agent-skills backup
 * (scripts/AgentSkillsBackup.ps1), so scripts/Restore-Echo.ps1 opens it with the same few lines of .NET:
 *
 *   "ECHOBAK1" (8) | salt (16) | iv (16) | rounds (int32, little endian) | AES-256-CBC cipher text | HMAC-SHA256 (32)
 *
 * The keys come from PBKDF2-SHA256 over the passphrase (64 bytes: 32 to encrypt, 32 for the HMAC). The HMAC covers
 * every byte before it (encrypt-then-MAC), so a wrong passphrase or a damaged file is refused before anything is
 * decrypted. Streams both ways, so no plain copy of the backup is ever written to disk.
 */
public final class BackupCipher {

    static final byte[] MAGIC = "ECHOBAK1".getBytes(StandardCharsets.US_ASCII);
    static final int ROUNDS = 200_000;
    static final int HEADER = 8 + 16 + 16 + 4;
    static final int TAG = 32;

    private BackupCipher() { }

    record Keys(byte[] enc, byte[] mac) { }

    static Keys keys(String passphrase, byte[] salt, int rounds) throws GeneralSecurityException {
        PBEKeySpec spec = new PBEKeySpec(passphrase.toCharArray(), salt, rounds, 512);
        try {
            byte[] all = SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256").generateSecret(spec).getEncoded();
            return new Keys(Arrays.copyOfRange(all, 0, 32), Arrays.copyOfRange(all, 32, 64));
        } finally {
            spec.clearPassword();
        }
    }

    /**
     * Opens an encrypting stream onto {@code out}. Write the plain bytes, then close it: closing writes the last
     * block and the HMAC, then closes {@code out}.
     */
    public static OutputStream encrypting(OutputStream out, String passphrase) throws IOException {
        try {
            SecureRandom rng = new SecureRandom();
            byte[] salt = new byte[16];
            byte[] iv = new byte[16];
            rng.nextBytes(salt);
            rng.nextBytes(iv);
            Keys k = keys(passphrase, salt, ROUNDS);
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(k.mac(), "HmacSHA256"));
            Cipher aes = Cipher.getInstance("AES/CBC/PKCS5Padding");
            aes.init(Cipher.ENCRYPT_MODE, new SecretKeySpec(k.enc(), "AES"), new IvParameterSpec(iv));
            byte[] header = ByteBuffer.allocate(HEADER).order(ByteOrder.LITTLE_ENDIAN)
                .put(MAGIC).put(salt).put(iv).putInt(ROUNDS).array();
            out.write(header);
            mac.update(header);
            OutputStream tee = new FilterOutputStream(out) {
                @Override public void write(int b) throws IOException { mac.update((byte) b); out.write(b); }
                @Override public void write(byte[] b, int off, int len) throws IOException { mac.update(b, off, len); out.write(b, off, len); }
                @Override public void close() throws IOException {
                    flush();
                    out.write(mac.doFinal());
                    out.close();
                }
            };
            return new CipherOutputStream(tee, aes);
        } catch (GeneralSecurityException ex) {
            throw new IOException("Could not start the encryption: " + ex.getMessage(), ex);
        }
    }

    /** Thrown when the passphrase is wrong or the file is damaged. Nothing was decrypted. */
    public static class BadBackupException extends IOException {
        public BadBackupException(String message) { super(message); }
    }

    /**
     * Checks the HMAC over the whole file first, then answers a stream of the plain bytes. A wrong passphrase or a
     * damaged file throws {@link BadBackupException} and decrypts nothing.
     */
    public static InputStream decrypting(Path file, String passphrase) throws IOException {
        long size = Files.size(file);
        if (size < HEADER + 16 + TAG) throw new BadBackupException("That file is too short to be an Echo backup.");
        byte[] header = new byte[HEADER];
        try (InputStream in = Files.newInputStream(file)) {
            if (in.readNBytes(header, 0, HEADER) != HEADER) throw new BadBackupException("That file is too short to be an Echo backup.");
        }
        if (!Arrays.equals(Arrays.copyOfRange(header, 0, 8), MAGIC)) throw new BadBackupException("That file is not an encrypted Echo backup (wrong header).");
        ByteBuffer hb = ByteBuffer.wrap(header).order(ByteOrder.LITTLE_ENDIAN);
        byte[] salt = Arrays.copyOfRange(header, 8, 24);
        byte[] iv = Arrays.copyOfRange(header, 24, 40);
        int rounds = hb.getInt(40);
        try {
            Keys k = keys(passphrase, salt, rounds);
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(k.mac(), "HmacSHA256"));
            byte[] tag = new byte[TAG];
            try (InputStream in = Files.newInputStream(file)) {
                long left = size - TAG;
                byte[] buf = new byte[1 << 16];
                while (left > 0) {
                    int n = in.read(buf, 0, (int) Math.min(buf.length, left));
                    if (n < 0) throw new BadBackupException("The backup file ended early.");
                    mac.update(buf, 0, n);
                    left -= n;
                }
                if (in.readNBytes(tag, 0, TAG) != TAG) throw new BadBackupException("The backup file ended early.");
            }
            if (!MessageDigest.isEqual(mac.doFinal(), tag)) {
                throw new BadBackupException("Wrong passphrase, or the file is damaged. Nothing was decrypted.");
            }
            Cipher aes = Cipher.getInstance("AES/CBC/PKCS5Padding");
            aes.init(Cipher.DECRYPT_MODE, new SecretKeySpec(k.enc(), "AES"), new IvParameterSpec(iv));
            InputStream body = Files.newInputStream(file);
            body.skipNBytes(HEADER);
            return new CipherInputStream(new BoundedInputStream(body, size - HEADER - TAG), aes);
        } catch (GeneralSecurityException ex) {
            throw new IOException("Could not start the decryption: " + ex.getMessage(), ex);
        }
    }

    /** Reads at most {@code limit} bytes, then reports the end. */
    static final class BoundedInputStream extends InputStream {
        private final InputStream in;
        private long left;

        BoundedInputStream(InputStream in, long limit) { this.in = in; this.left = limit; }

        @Override public int read() throws IOException {
            if (left <= 0) return -1;
            int b = in.read();
            if (b >= 0) left--;
            return b;
        }

        @Override public int read(byte[] b, int off, int len) throws IOException {
            if (left <= 0) return -1;
            int n = in.read(b, off, (int) Math.min(len, left));
            if (n > 0) left -= n;
            return n;
        }

        @Override public void close() throws IOException { in.close(); }
    }
}
