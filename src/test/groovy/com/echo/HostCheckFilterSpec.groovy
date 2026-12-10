package com.echo

import org.springframework.mock.web.MockHttpServletRequest
import org.springframework.mock.web.MockHttpServletResponse
import jakarta.servlet.FilterChain
import spock.lang.Unroll

/** Story 7063 (security review 7062, L2): Echo answers only to this computer's own names (DNS rebinding). */
class HostCheckFilterSpec extends EchoSpockBaseSpec {

    @Unroll
    def "#seq. a Host of #host should be #outcome"() {
        given:
        def filter = new HostCheckFilter(bind, extra)
        def req = new MockHttpServletRequest('GET', '/api/ping')
        if (host != null) req.addHeader('Host', host)
        def res = new MockHttpServletResponse()
        FilterChain chain = Mock()

        when:
        filter.doFilter(req, res, chain)

        then:
        (allowed ? 1 : 0) * chain.doFilter(_, _)
        res.status == (allowed ? 200 : 421)

        where:
        seq | host                     | bind        | extra         || allowed
        1   | 'localhost:8770'         | '127.0.0.1' | ''            || true
        2   | '127.0.0.1:8770'         | '127.0.0.1' | ''            || true
        3   | 'LOCALHOST'              | '127.0.0.1' | ''            || true
        4   | '[::1]:8770'             | '127.0.0.1' | ''            || true
        5   | null                     | '127.0.0.1' | ''            || true
        6   | 'evil.example:8770'      | '127.0.0.1' | ''            || false
        7   | 'localhost.evil.example' | '127.0.0.1' | ''            || false
        8   | '10.0.0.9:8770'          | '10.0.0.9'  | ''            || true
        9   | '10.0.0.9:8770'          | '0.0.0.0'   | ''            || false
        10  | 'echo.lan:8770'          | '0.0.0.0'   | 'echo.lan, x' || true
        outcome = allowed ? 'let through' : 'refused with 421'
    }
}
