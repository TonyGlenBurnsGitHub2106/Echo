package com.echo

// Leonardo Story 7045 (Echo): GET /api/system/update/runs -- Settings -> Update Times, every update's steps and where
// the time goes.

import com.echo.UpdateRunModels.Average
import com.echo.UpdateRunModels.Run
import com.echo.UpdateRunModels.Step
import org.spockframework.spring.SpringBean
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest

import java.time.LocalDateTime

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status

@WebMvcTest(UpdateTimesController)
class UpdateTimesControllerSpec extends EchoWebSpec {

    @SpringBean UpdateRunRepository repo = Mock()

    static Run run(int id, int whole, int steps) {
        LocalDateTime t = LocalDateTime.of(2026, 12, 9, 17, 22, 2)
        new Run(id, 'build-x' + id, '1.49.0', '1.48.0', 'done', 'Echo was updated.', 'button', t, t, t.plusSeconds(48),
                whole, steps, whole - steps, 'WORKPC', 2, [])
    }

    def "update times should answer 401 signed out"() {

        expect:
        mvc.perform(get('/api/system/update/runs')).andExpect(status().isUnauthorized())
    }

    def "update times should give each update its own steps, the total and the averages"() {

        given:
        LocalDateTime t = LocalDateTime.of(2026, 12, 9, 17, 22, 3)

        when:
        def result = mvc.perform(asUser(get('/api/system/update/runs')))

        then:
        1 * repo.list(0, 50) >> [run(7, 48000, 40000), run(6, 13000, 12000)]
        1 * repo.stepsForPage(0, 50) >> [new Step(7, 1, 'Download the program', t, 30000, '35.3 MB'),
                                         new Step(7, 2, 'Start Echo', t, 10000, null),
                                         new Step(6, 1, 'Download the program', t, 12000, '35.3 MB')]
        1 * repo.averages(10) >> [new Average('step', 'Download the program', 1, 21000, 30000, 2, 2),
                                  new Average('whole', 'The whole update', 100001, 30500, 48000, 2, 2)]
        result.andExpect(status().isOk())
              .andExpect(jsonPath('$.total').value(2))
              .andExpect(jsonPath('$.runs[0].id').value(7))
              .andExpect(jsonPath('$.runs[0].betweenMs').value(8000))
              .andExpect(jsonPath('$.runs[0].steps.length()').value(2))
              .andExpect(jsonPath('$.runs[0].steps[0].detail').value('35.3 MB'))
              .andExpect(jsonPath('$.runs[1].steps.length()').value(1))
              .andExpect(jsonPath('$.averages[1].kind').value('whole'))
              .andExpect(jsonPath('$.lastN').value(10))
    }

    def "no updates yet should give an empty page with a total of zero"() {

        when:
        def result = mvc.perform(asUser(get('/api/system/update/runs')))

        then:
        1 * repo.list(0, 50) >> []
        1 * repo.stepsForPage(0, 50) >> []
        1 * repo.averages(10) >> []
        result.andExpect(status().isOk())
              .andExpect(jsonPath('$.total').value(0))
              .andExpect(jsonPath('$.runs.length()').value(0))
    }

    def "a page size or last-N out of range should fall back to the defaults"() {

        when:
        mvc.perform(asUser(get('/api/system/update/runs').param('offset', '-5').param('pageSize', '5000').param('lastN', '0')))

        then:
        1 * repo.list(0, 50) >> []
        1 * repo.stepsForPage(0, 50) >> []
        1 * repo.averages(10) >> []
    }

    def "the next page should pass its offset through"() {

        when:
        mvc.perform(asUser(get('/api/system/update/runs').param('offset', '50').param('pageSize', '50')))

        then:
        1 * repo.list(50, 50) >> []
        1 * repo.stepsForPage(50, 50) >> []
        1 * repo.averages(10) >> []
    }
}
