using System.Net;
using Yarp.ReverseProxy.Forwarder;

var builder = WebApplication.CreateBuilder(new WebApplicationOptions { Args = args, ContentRootPath = AppContext.BaseDirectory });
builder.Services.AddHttpForwarder();
builder.Services.AddSingleton<GameServer>();
builder.Services.AddHostedService(services => services.GetRequiredService<GameServer>());

var app = builder.Build();
var game = app.Services.GetRequiredService<GameServer>();
var forwarder = app.Services.GetRequiredService<IHttpForwarder>();
var client = new HttpMessageInvoker(new SocketsHttpHandler
{
    UseProxy = false,
    UseCookies = false,
    AllowAutoRedirect = false,
    AutomaticDecompression = DecompressionMethods.None,
    ActivityHeadersPropagator = null,
    ConnectTimeout = TimeSpan.FromSeconds(5),
});
var plan = new ForwarderRequestConfig { Version = HttpVersion.Version11, VersionPolicy = HttpVersionPolicy.RequestVersionExact };

var starting = await File.ReadAllBytesAsync(Path.Combine(AppContext.BaseDirectory, "starting.html"));

app.Map("/{**path}", async (HttpContext http) =>
{
    var page = HttpMethods.IsGet(http.Request.Method) && http.Request.Headers.Accept.ToString().Contains("text/html");
    var patience = page ? 0.3 : http.Request.Path == "/healthz" ? 0 : 20;
    if (await game.AddressAsync(TimeSpan.FromSeconds(patience), http.RequestAborted) is not { } address)
    {
        http.Response.StatusCode = StatusCodes.Status503ServiceUnavailable;
        http.Response.Headers.CacheControl = "no-store";
        http.Response.Headers.RetryAfter = "2";
        if (page)
        {
            http.Response.ContentType = "text/html; charset=utf-8";
            await http.Response.Body.WriteAsync(starting);
            return;
        }
        await http.Response.WriteAsync("D Point is not running. The reason is in the Windows Event Viewer, under Application.");
        return;
    }
    await forwarder.SendAsync(http, address, client, plan, HttpTransformer.Default);
});
app.Run();
