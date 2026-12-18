using System;
using System.IO;
using System.Drawing;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Text;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

[assembly: AssemblyTitle("CivilPlan｜施工进度计划编制系统")]
[assembly: AssemblyProduct("CivilPlan")]
[assembly: AssemblyVersion("2.1.0.0")]
[assembly: AssemblyFileVersion("2.1.0.0")]

namespace CivilPlan {
    static class Program {
        public const string Title = "CivilPlan｜施工进度计划编制系统";

        static byte[] Resource(string name) {
            using (Stream input = Assembly.GetExecutingAssembly().GetManifestResourceStream(name))
            using (var bytes = new MemoryStream()) {
                input.CopyTo(bytes);
                return bytes.ToArray();
            }
        }

        static string Hash(byte[] bytes) {
            using (var hash = SHA256.Create())
                return BitConverter.ToString(hash.ComputeHash(bytes)).Replace("-", "").ToLowerInvariant();
        }

        // Keep this method separate so a missing WebView2 assembly is caught by Main.
        static bool CheckRuntime() {
            return typeof(WebView2).Assembly.GetName().Name == "Microsoft.Web.WebView2.WinForms"
                && !String.IsNullOrWhiteSpace(CoreWebView2Environment.GetAvailableBrowserVersionString(null));
        }

        [STAThread]
        static int Main(string[] args) {
            bool test = Array.IndexOf(args, "--self-test") >= 0;
            int code = 1;
            try {
                var page = Resource("page");
                var checks = Encoding.ASCII.GetString(Resource("checks")).Split('\n');
                if (checks.Length != 4 || page.Length == 0 || Hash(page) != checks[0])
                    throw new InvalidDataException("内嵌页面校验失败。");
                code = 2;
                var files = new[] { "Microsoft.Web.WebView2.Core.dll",
                    "Microsoft.Web.WebView2.WinForms.dll", "WebView2Loader.dll" };
                for (int i = 0; i < files.Length; i++) {
                    var file = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, files[i]);
                    if (!File.Exists(file) || Hash(File.ReadAllBytes(file)) != checks[i + 1])
                        throw new InvalidDataException("依赖文件缺失或损坏，请重新完整解压程序包。\n" + files[i]);
                }
                code = 3;
                if (!CheckRuntime()) throw new InvalidOperationException("无法获取 WebView2 运行时版本。");
                if (test) return 0;
                code = 4;
                Run(page);
                return 0;
            } catch (Exception ex) {
                if (!test) MessageBox.Show((code == 3 ? "请检查 Microsoft Edge WebView2 运行时。\n" : "")
                    + ex.Message, Title, MessageBoxButtons.OK, MessageBoxIcon.Error);
                return code;
            }
        }

        static void Run(byte[] page) {
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            using (var window = new Desktop(page)) Application.Run(window);
        }
    }

    sealed class Desktop : Form {
        // A constant synthetic origin isolates page storage from the executable's location.
        const string Origin = "https://civilplan.invalid/";
        const string Headers = "Content-Type: text/html; charset=utf-8\r\nCache-Control: no-store\r\n"
            + "Content-Security-Policy: default-src 'none'; script-src 'unsafe-inline'; "
            + "style-src 'unsafe-inline'; img-src data: blob:; base-uri 'none'; form-action 'none'; "
            + "frame-ancestors 'none'; connect-src 'none'\r\nX-Content-Type-Options: nosniff";
        readonly WebView2 view = new WebView2();
        readonly Timer closeTimeout = new Timer { Interval = 10000 };
        bool ready, awaitingReply, forceAvailable, authorized, saving;

        [DllImport("user32.dll")] static extern uint GetDpiForWindow(IntPtr hwnd);
        [StructLayout(LayoutKind.Sequential)]
        struct Rect { public int Left, Top, Right, Bottom; }

        public Desktop(byte[] page) {
            Text = Program.Title;
            Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
            StartPosition = FormStartPosition.Manual;
            AutoScaleMode = AutoScaleMode.None;
            var area = Screen.FromPoint(Cursor.Position).WorkingArea;
            Location = area.Location;
            float scale = GetDpiForWindow(Handle) / 96f;
            int width = Math.Min((int)(1800 * scale), (int)(area.Width * 0.96));
            int height = Math.Min((int)(1160 * scale), (int)(area.Height * 0.96));
            Bounds = new Rectangle(area.Left + (area.Width - width) / 2,
                area.Top + (area.Height - height) / 2, width, height);
            SetMinimum(area, scale);
            BackColor = Color.FromArgb(247, 249, 247);
            view.DefaultBackgroundColor = BackColor;
            view.Dock = DockStyle.Fill;
            Controls.Add(view);
            view.KeyDown += (sender, e) => {
                if (!ready || e.KeyData != (Keys.Control | Keys.P)) return;
                e.SuppressKeyPress = true;
                BeginInvoke(new Action(() => {
                    if (ready && !IsDisposed) view.CoreWebView2.PostWebMessageAsString("print");
                }));
            };
            Shown += async (sender, e) => await StartBrowser(page);
            FormClosing += RequestClose;
            closeTimeout.Tick += (sender, e) => {
                closeTimeout.Stop();
                forceAvailable = true;
                Text = Program.Title + "　等待页面确认，再次关闭将强制退出";
            };
            Disposed += (sender, e) => closeTimeout.Dispose();
        }

        void SetMinimum(Rectangle area, float scale) {
            MinimumSize = new Size(Math.Min((int)(840 * scale), (int)(area.Width * 0.96)),
                Math.Min((int)(560 * scale), (int)(area.Height * 0.96)));
        }

        protected override void WndProc(ref Message m) {
            const int DpiChanged = 0x02E0;
            if (m.Msg == DpiChanged) {
                var r = (Rect)Marshal.PtrToStructure(m.LParam, typeof(Rect));
                var bounds = Rectangle.FromLTRB(r.Left, r.Top, r.Right, r.Bottom);
                SetMinimum(Screen.FromRectangle(bounds).WorkingArea, (m.WParam.ToInt32() & 0xffff) / 96f);
                Bounds = bounds;
            }
            base.WndProc(ref m);
        }

        async Task StartBrowser(byte[] page) {
            try {
                var profile = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                    "CivilPlan", "WebView2-2.1");
                var options = new CoreWebView2EnvironmentOptions("--disable-background-networking");
                var env = await CoreWebView2Environment.CreateAsync(null, profile, options);
                if (IsDisposed) return;
                await view.EnsureCoreWebView2Async(env);
                if (IsDisposed) return;
                var core = view.CoreWebView2;
                view.AllowExternalDrop = false;
                core.Settings.AreDefaultContextMenusEnabled = false;
                core.Settings.AreBrowserAcceleratorKeysEnabled = false;
                core.Settings.AreDevToolsEnabled = false;
                core.Settings.AreHostObjectsAllowed = false;
                core.Settings.IsStatusBarEnabled = false;
                core.Settings.IsPasswordAutosaveEnabled = false;
                core.Settings.IsGeneralAutofillEnabled = false;
                core.Settings.IsBuiltInErrorPageEnabled = false;
                core.NewWindowRequested += (sender, e) => e.Handled = true;
                core.LaunchingExternalUriScheme += (sender, e) => e.Cancel = true;
                // Each individual export still requires a native Save As confirmation.
                core.PermissionRequested += (sender, e) => {
                    e.State = e.Uri == Origin && e.PermissionKind == CoreWebView2PermissionKind.MultipleAutomaticDownloads
                        ? CoreWebView2PermissionState.Allow : CoreWebView2PermissionState.Deny;
                };
                core.FrameNavigationStarting += (sender, e) => e.Cancel = true;
                core.NavigationStarting += (sender, e) => e.Cancel = ready || e.Uri != Origin;
                core.AddWebResourceRequestedFilter("*", CoreWebView2WebResourceContext.All);
                core.WebResourceRequested += (sender, e) => {
                    string uri = e.Request.Uri;
                    if (uri == Origin && e.Request.Method == "GET")
                        e.Response = env.CreateWebResourceResponse(new MemoryStream(page, false), 200, "OK", Headers);
                    else if (!uri.StartsWith("blob:" + Origin, StringComparison.Ordinal) && !uri.StartsWith("data:", StringComparison.Ordinal))
                        e.Response = env.CreateWebResourceResponse(new MemoryStream(), 403, "Forbidden", "Content-Type: text/plain");
                };
                core.NavigationCompleted += (sender, e) => {
                    if (e.IsSuccess && core.Source == Origin) {
                        ready = true;
                        view.Focus();
                    } else if (!ready) ShowFailure("本地页面加载失败，请重新打开 CivilPlan。");
                };
                core.WebMessageReceived += Receive;
                core.DownloadStarting += Download;
                core.Navigate(Origin);
            } catch (Exception ex) {
                if (!IsDisposed) ShowFailure("无法打开本地页面。请检查 Microsoft Edge WebView2 运行时。\n" + ex.Message);
            }
        }

        void ShowFailure(string message) {
            view.Visible = false;
            Controls.Add(new Label { Dock = DockStyle.Fill, TextAlign = ContentAlignment.MiddleCenter, Text = message });
        }

        void RequestClose(object sender, FormClosingEventArgs e) {
            if (saving) { e.Cancel = true; return; }
            if (!ready || authorized || forceAvailable) return;
            e.Cancel = true;
            if (awaitingReply) return;
            awaitingReply = true;
            closeTimeout.Start();
            try { view.CoreWebView2.PostWebMessageAsString("request-close"); }
            catch (Exception) { closeTimeout.Stop(); e.Cancel = false; }
        }

        void Receive(object sender, CoreWebView2WebMessageReceivedEventArgs e) {
            if (!awaitingReply || e.Source != Origin) return;
            string reply;
            try { reply = e.TryGetWebMessageAsString(); }
            catch (ArgumentException) { return; }
            if (reply != "allow-close" && reply != "cancel-close") return;
            awaitingReply = forceAvailable = false;
            closeTimeout.Stop();
            Text = Program.Title;
            authorized = reply == "allow-close";
            if (authorized) BeginInvoke(new Action(Close));
        }

        void Download(object sender, CoreWebView2DownloadStartingEventArgs e) {
            e.Handled = true;
            string name = Path.GetFileName(e.ResultFilePath);
            string ext = Path.GetExtension(name).ToLowerInvariant();
            if (saving || !e.DownloadOperation.Uri.StartsWith("blob:" + Origin, StringComparison.Ordinal)
                || Array.IndexOf(new[] { ".json", ".png", ".dxf", ".csv", ".zip", ".html" }, ext) < 0) {
                e.Cancel = true;
                return;
            }
            // A WinForms modal dialog must run after returning from the WebView2 callback.
            saving = true;
            var wait = e.GetDeferral();
            BeginInvoke(new Action(() => {
                try {
                    using (var picker = new SaveFileDialog {
                        Title = "导出文件", FileName = name, DefaultExt = ext.Substring(1),
                        Filter = ext.Substring(1).ToUpperInvariant() + " 文件 (*" + ext + ")|*" + ext,
                        RestoreDirectory = true, CheckPathExists = true, OverwritePrompt = true
                    }) {
                        picker.FileOk += (s, args) => {
                            if (String.Equals(Path.GetExtension(picker.FileName), ext, StringComparison.OrdinalIgnoreCase)) return;
                            args.Cancel = true;
                            MessageBox.Show(this, "请保留 " + ext + " 扩展名。", Program.Title);
                        };
                        if (picker.ShowDialog(this) == DialogResult.OK) e.ResultFilePath = picker.FileName;
                        else e.Cancel = true;
                    }
                } catch (Exception ex) {
                    e.Cancel = true;
                    MessageBox.Show(this, "导出失败。\n" + ex.Message, Program.Title);
                } finally {
                    saving = false;
                    wait.Complete();
                }
            }));
        }
    }
}
