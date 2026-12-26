using System.Diagnostics;

sealed class GameServer(IConfiguration settings, IHostApplicationLifetime life, ILogger<GameServer> log) : BackgroundService
{
    static readonly string Home = AppContext.BaseDirectory;
    volatile TaskCompletionSource<string> address = NewAddress();
    volatile Process? node;

    static TaskCompletionSource<string> NewAddress() => new(TaskCreationOptions.RunContinuationsAsynchronously);

    public async Task<string?> AddressAsync(TimeSpan patience, CancellationToken gone)
    {
        try { return await address.Task.WaitAsync(patience, gone); }
        catch (TimeoutException) { return null; }
    }

    protected override async Task ExecuteAsync(CancellationToken stop)
    {
        using var asked = life.ApplicationStopping.Register(AskToStop);
        for (var pause = 1; !life.ApplicationStopping.IsCancellationRequested; pause = Math.Min(pause * 2, 30))
        {
            var clock = Stopwatch.StartNew();
            try { await RunAsync(); }
            catch (Exception e) { log.LogError(e, "The game server could not be started"); }
            address = NewAddress();
            if (life.ApplicationStopping.IsCancellationRequested) return;
            if (clock.Elapsed > TimeSpan.FromMinutes(1)) pause = 1;
            log.LogError("The game server ended by itself. Starting it again in {Pause} s", pause);
            try { await Task.Delay(TimeSpan.FromSeconds(pause), life.ApplicationStopping); }
            catch (OperationCanceledException) { return; }
        }
    }

    async Task RunAsync()
    {
        var start = new ProcessStartInfo(Path.Combine(Home, "node", "node.exe"), "start.mjs")
        {
            WorkingDirectory = Path.Combine(Home, "game"),
            UseShellExecute = false,
            CreateNoWindow = true,
            RedirectStandardInput = true,
            RedirectStandardOutput = true,
            RedirectStandardError = true,
        };
        foreach (var name in new[] { "HULLDOWN_TEST", "NODE_OPTIONS", "THREADS" }) start.Environment.Remove(name);
        start.Environment["PUBLIC_URL"] = settings["DPoint:PublicUrl"];
        start.Environment["IP_HEADER"] = settings["DPoint:IpHeader"];
        start.Environment["MAX_LOBBIES"] = settings["DPoint:MaxLobbies"];
        start.Environment["DATA_FOLDER"] = settings["DPoint:DataFolder"] is { Length: > 0 } folder ? folder : Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.CommonApplicationData), "D Point");
        start.Environment["STATS_PASSWORD"] = settings["DPoint:StatsPassword"];
        using var process = new Process { StartInfo = start };
        process.OutputDataReceived += (_, e) =>
        {
            if (e.Data is not { } line) return;
            if (line.StartsWith("READY ")) address.TrySetResult("http://127.0.0.1:" + line[6..]);
            else log.LogInformation("{Line}", line);
        };
        process.ErrorDataReceived += (_, e) => { if (!string.IsNullOrWhiteSpace(e.Data)) log.LogWarning("{Line}", e.Data); };
        process.Start();
        node = process;
        process.BeginOutputReadLine();
        process.BeginErrorReadLine();
        if (life.ApplicationStopping.IsCancellationRequested) AskToStop();
        await process.WaitForExitAsync();
        node = null;
    }

    void AskToStop()
    {
        try { node?.StandardInput.Close(); }
        catch (InvalidOperationException) { }
    }

    public override async Task StopAsync(CancellationToken hurry)
    {
        AskToStop();
        var running = node;
        if (running is not null)
            try { await running.WaitForExitAsync(CancellationToken.None).WaitAsync(TimeSpan.FromSeconds(6), hurry); }
            catch (Exception e) when (e is TimeoutException or OperationCanceledException) { try { running.Kill(true); } catch (InvalidOperationException) { } }
            catch (InvalidOperationException) { }
        await base.StopAsync(hurry);
    }
}
