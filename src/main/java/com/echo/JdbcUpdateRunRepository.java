package com.echo;

import com.echo.UpdateRunModels.Average;
import com.echo.UpdateRunModels.Run;
import com.echo.UpdateRunModels.Step;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

import javax.sql.DataSource;
import java.util.List;

/** SQL Server backed {@link UpdateRunRepository} (Leonardo Story 7045, Echo Story 5653). Procs only. */
@Repository
public class JdbcUpdateRunRepository implements UpdateRunRepository {

    private final SolutionJdbc db;

    public JdbcUpdateRunRepository(DataSource ds) { this.db = new SolutionJdbc(new JdbcTemplate(ds)); }

    @Override
    public List<Run> list(int offset, int pageSize) {
        return db.list("EXEC dbo.stp_UpdateRun_List ?, ?", Run::of, offset, pageSize);
    }

    @Override
    public List<Step> stepsForPage(int offset, int pageSize) {
        return db.list("EXEC dbo.stp_UpdateRunStep_ListForPage ?, ?", Step::of, offset, pageSize);
    }

    @Override
    public List<Average> averages(int lastN) {
        return db.list("EXEC dbo.stp_UpdateRun_StepAverages ?", Average::of, lastN);
    }
}
