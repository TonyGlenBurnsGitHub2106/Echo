package com.echo

// Story 6957: a database that cannot answer is a 503 with a plain sentence, never a bare 500, so the
// sign-in pages say what is wrong instead of asking for a password.

import org.springframework.dao.QueryTimeoutException
import org.springframework.jdbc.CannotGetJdbcConnectionException

import spock.lang.Unroll

class DatabaseUnavailableErrorsSpec extends EchoSpockBaseSpec {

    @Unroll
    def "databaseDown should answer 503 with the database sentence when #what"() {

        when:
        def r = new DatabaseUnavailableErrors().databaseDown(ex)

        then:
        r.statusCode.value() == 503
        r.body.ok == false
        r.body.databaseDown == true
        r.body.error == DatabaseUnavailableErrors.MESSAGE
        r.body.message == DatabaseUnavailableErrors.MESSAGE
        r.body.error.startsWith('Echo cannot reach its database right now.')

        where:
        what                                  | ex
        'no connection comes from the pool'   | new CannotGetJdbcConnectionException('Failed to obtain JDBC Connection')
        'a query runs out of time'            | new QueryTimeoutException('timed out')
    }

    def "ApiClientBrief should tell the agent what a 503 means when read"() {

        expect:
        ApiClientBrief.textFor(new ApiClientModels.ApiClient(7, 'rex', 'Rex', 'abcd', true, true, '/api/solutions/',
            null, null, null, null, 1, 0, 0), 'http://localhost:8770').contains('- 503: Echo cannot reach its database right now.')
    }
}
