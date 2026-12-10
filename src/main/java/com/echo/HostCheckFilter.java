package com.echo;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.HashSet;
import java.util.Locale;
import java.util.Set;

/**
 * Story 7063 (Echo, Story 5653), from the public-repo security review (7062, finding L2): refuse a request whose Host
 * header is not this computer's own name for Echo. A hostile web page can point its own domain at 127.0.0.1 ("DNS
 * rebinding") and then talk to Echo from the user's browser; its Host header still carries that domain, so it is
 * refused here before anything else runs. Allowed: localhost, 127.0.0.1, [::1], the address Echo is bound to, and any
 * names in echo.allowed-hosts (comma separated) for a machine that serves Echo under another name. A request with no
 * Host header (HTTP/1.0, some tools) is let through: a browser always sends one.
 */
public class HostCheckFilter extends OncePerRequestFilter {

    private final Set<String> allowed = new HashSet<>();

    public HostCheckFilter(String bindAddress, String extraHosts) {
        allowed.add("localhost");
        allowed.add("127.0.0.1");
        allowed.add("[::1]");
        allowed.add("::1");
        String bind = bindAddress == null ? "" : bindAddress.trim().toLowerCase(Locale.ROOT);
        if (!bind.isEmpty() && !"0.0.0.0".equals(bind) && !"::".equals(bind)) allowed.add(bind);
        if (extraHosts != null) for (String h : extraHosts.split(",")) if (!h.isBlank()) allowed.add(h.trim().toLowerCase(Locale.ROOT));
    }

    /** The host part of a Host header: "localhost:8770" -> "localhost", "[::1]:8770" -> "[::1]". */
    static String hostOf(String header) {
        String h = header.trim().toLowerCase(Locale.ROOT);
        if (h.startsWith("[")) {
            int end = h.indexOf(']');
            return end > 0 ? h.substring(0, end + 1) : h;
        }
        int colon = h.indexOf(':');
        return colon >= 0 ? h.substring(0, colon) : h;
    }

    boolean allows(String header) {
        return header == null || header.isBlank() || allowed.contains(hostOf(header));
    }

    @Override
    protected void doFilterInternal(HttpServletRequest req, HttpServletResponse res, FilterChain chain)
            throws ServletException, IOException {
        if (!allows(req.getHeader("Host"))) {
            res.setStatus(421);   // Misdirected Request
            res.setContentType("text/plain;charset=UTF-8");
            res.getWriter().write("Echo answers only on this computer's own address.");
            return;
        }
        chain.doFilter(req, res);
    }
}
