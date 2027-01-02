package app.zipcart.store;

import java.math.BigInteger;
import java.security.MessageDigest;

/** RFC 8032 Ed25519 স্বাক্ষর-যাচাই (শুধু verify)। BigInteger দিয়ে লেখা, কোনো বাহ্যিক লাইব্রেরি নেই —
 *  পুরনো Android-এ (API 24+) Ed25519 পাওয়া যায় না বলে। ছোট বার্তায় একবারের যাচাই, গতি জরুরি নয়। */
final class Ed25519 {
    private static final BigInteger P = BigInteger.ONE.shiftLeft(255).subtract(BigInteger.valueOf(19));
    private static final BigInteger L = BigInteger.ONE.shiftLeft(252).add(new BigInteger("27742317777372353535851937790883648493"));
    private static final BigInteger D = BigInteger.valueOf(-121665).multiply(BigInteger.valueOf(121666).modInverse(P)).mod(P);
    private static final BigInteger I = BigInteger.valueOf(2).modPow(P.subtract(BigInteger.ONE).shiftRight(2), P);
    private static final BigInteger[] B;
    static {
        BigInteger y = BigInteger.valueOf(4).multiply(BigInteger.valueOf(5).modInverse(P)).mod(P);
        B = new BigInteger[]{xFor(y, 0), y};
    }

    private Ed25519() {}

    private static BigInteger xFor(BigInteger y, int sign) {
        BigInteger y2 = y.multiply(y).mod(P);
        BigInteger x2 = y2.subtract(BigInteger.ONE).multiply(D.multiply(y2).add(BigInteger.ONE).modInverse(P)).mod(P);
        BigInteger x = x2.modPow(P.add(BigInteger.valueOf(3)).shiftRight(3), P);
        if (!x.multiply(x).subtract(x2).mod(P).equals(BigInteger.ZERO)) x = x.multiply(I).mod(P);
        if (!x.multiply(x).subtract(x2).mod(P).equals(BigInteger.ZERO)) return null;
        if (x.testBit(0) != (sign == 1)) x = P.subtract(x).mod(P);
        return x;
    }

    private static BigInteger[] add(BigInteger[] a, BigInteger[] b) {
        BigInteger t = D.multiply(a[0]).multiply(b[0]).multiply(a[1]).multiply(b[1]).mod(P);
        BigInteger x = a[0].multiply(b[1]).add(b[0].multiply(a[1])).multiply(BigInteger.ONE.add(t).modInverse(P)).mod(P);
        BigInteger y = a[1].multiply(b[1]).add(a[0].multiply(b[0])).multiply(BigInteger.ONE.subtract(t).mod(P).modInverse(P)).mod(P);
        return new BigInteger[]{x, y};
    }

    private static BigInteger[] mul(BigInteger[] p, BigInteger e) {
        BigInteger[] r = {BigInteger.ZERO, BigInteger.ONE};
        for (int i = e.bitLength() - 1; i >= 0; i--) {
            r = add(r, r);
            if (e.testBit(i)) r = add(r, p);
        }
        return r;
    }

    private static BigInteger le(byte[] b, int off, int len) {
        byte[] r = new byte[len + 1];
        for (int i = 0; i < len; i++) r[len - i] = b[off + i];
        return new BigInteger(r);
    }

    private static BigInteger[] decode(byte[] b, int off) {
        byte[] c = new byte[32];
        System.arraycopy(b, off, c, 0, 32);
        int sign = (c[31] >> 7) & 1;
        c[31] &= 0x7f;
        BigInteger y = le(c, 0, 32);
        if (y.compareTo(P) >= 0) return null;
        BigInteger x = xFor(y, sign);
        if (x == null || (x.signum() == 0 && sign == 1)) return null;
        return new BigInteger[]{x, y};
    }

    static boolean verify(byte[] spkiOrRaw, byte[] message, byte[] sig) {
        try {
            if (sig == null || sig.length != 64 || spkiOrRaw == null) return false;
            // X.509 SPKI = ১২ বাইটের ভূমিকা + ৩২ বাইটের কী
            byte[] pub = spkiOrRaw.length == 44 ? java.util.Arrays.copyOfRange(spkiOrRaw, 12, 44) : spkiOrRaw;
            if (pub.length != 32) return false;
            BigInteger[] a = decode(pub, 0), r = decode(sig, 0);
            if (a == null || r == null) return false;
            BigInteger s = le(sig, 32, 32);
            if (s.compareTo(L) >= 0) return false;
            MessageDigest md = MessageDigest.getInstance("SHA-512");
            md.update(sig, 0, 32); md.update(pub); md.update(message);
            byte[] h = md.digest();
            BigInteger k = le(h, 0, 64).mod(L);
            BigInteger[] left = mul(B, s), right = add(r, mul(a, k));
            return left[0].equals(right[0]) && left[1].equals(right[1]);
        } catch (Exception e) { return false; }
    }
}
