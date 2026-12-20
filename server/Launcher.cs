// Windows LAN launcher. All game logic, certificate management and protocol
// validation live in the same Node server used by the Linux CLI.
using System;
using System.Collections.Concurrent;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Linq;
using System.Net;
using System.Net.NetworkInformation;
using System.Net.Sockets;
using System.Text;
using System.Windows.Forms;

internal sealed class Launcher : Form
{
    private static readonly Color Lime = Color.FromArgb(222, 255, 35);
    private static readonly Color Muted = Color.FromArgb(173, 185, 210);
    private static readonly Color Panel = Color.FromArgb(34, 41, 61);
    private readonly ComboBox adapters = new ComboBox();
    private readonly NumericUpDown port = PortField(8787);
    private readonly NumericUpDown webPort = PortField(8788);
    private readonly CheckBox web = new CheckBox();
    private readonly TextBox output = new TextBox();
    private readonly Button start = MakeButton("局域网开服", true);
    private readonly Button stop = MakeButton("停止服务", false);
    private readonly Button refresh = MakeButton("刷新网卡", false);
    private readonly Button copy = MakeButton("复制信息", false);
    private readonly Label status = Caption("", Lime);
    private readonly ConcurrentQueue<string> messages = new ConcurrentQueue<string>();
    private Process server;

    [STAThread]
    private static void Main()
    {
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        Directory.SetCurrentDirectory(Application.StartupPath);
        using (var form = new Launcher())
            Application.Run(form);
    }

    private Launcher()
    {
        Text = "极夜狂飙  ·  NightRush Server";
        Icon = System.Drawing.Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        StartPosition = FormStartPosition.CenterScreen;
        BackColor = Color.FromArgb(15, 19, 32);
        ForeColor = Color.White;
        Font = new Font("Microsoft YaHei UI", 10);
        AutoScaleDimensions = new SizeF(96, 96);
        AutoScaleMode = AutoScaleMode.Dpi;
        ClientSize = new Size(706, 500);
        MinimumSize = new Size(722, 539);
        Padding = new Padding(24, 16, 24, 20);

        var grid = new TableLayoutPanel { Dock = DockStyle.Fill, ColumnCount = 4, RowCount = 9 };
        grid.ColumnStyles.Add(new ColumnStyle(SizeType.Percent, 100));
        for (int i = 1; i < 4; ++i) grid.ColumnStyles.Add(new ColumnStyle(SizeType.Absolute, 114));
        foreach (var height in new[] { 46, 30, 30, 40, 43, 42, 46, 0, 46 })
            grid.RowStyles.Add(height == 0 ? new RowStyle(SizeType.Percent, 100) :
                new RowStyle(SizeType.Absolute, height));
        Controls.Add(grid);
        var title = Caption("NIGHTRUSH    /    好友服务器", Color.White);
        title.Font = new Font(Font.FontFamily, 16, FontStyle.Bold);
        Place(grid, title, 0, 0, 3);
        status.TextAlign = ContentAlignment.MiddleRight;
        Place(grid, status, 3, 0, 1);
        Place(grid, Caption("选择与好友互通的网卡。Windows 防火墙提示时，请只勾选专用网络。", Muted), 0, 1, 4);
        Place(grid, Caption("本机网卡与内网地址", Color.White), 0, 2, 2);
        Place(grid, Caption("比赛端口", Color.White), 2, 2, 1);
        adapters.DropDownStyle = ComboBoxStyle.DropDownList;
        adapters.DisplayMember = "Label";
        adapters.ValueMember = "Address";
        Place(grid, adapters, 0, 3, 2);
        Place(grid, port, 2, 3, 1);
        Place(grid, refresh, 3, 3, 1);
        web.Text = "启用网页试玩（HTTP 明文传输，仅限可信内网）";
        web.CheckedChanged += delegate { webPort.Enabled = web.Checked; };
        Place(grid, web, 0, 4, 2);
        Place(grid, Caption("网页端口", Muted), 2, 4, 1);
        Place(grid, webPort, 3, 4, 1);
        Place(grid, Caption("开服后，将地址和证书指纹发给好友核对。", Muted), 0, 5, 2);
        Place(grid, start, 2, 5, 1);
        Place(grid, stop, 3, 5, 1);
        Place(grid, Caption("连接信息", Color.White), 0, 6, 4);
        output.Multiline = output.ReadOnly = true;
        output.BackColor = Color.FromArgb(7, 10, 19);
        output.ForeColor = Color.FromArgb(120, 241, 255);
        output.Font = new Font("Consolas", 10);
        output.ScrollBars = ScrollBars.Vertical;
        output.BorderStyle = BorderStyle.None;
        Place(grid, output, 0, 7, 4);
        Place(grid, Caption("关闭窗口将停止服务器，并断开所有房间。", Muted), 0, 8, 3);
        Place(grid, copy, 3, 8, 1);
        start.Click += delegate { StartServer(); };
        stop.Click += delegate { StopServer(); };
        refresh.Click += delegate { LoadAdapters(); };
        copy.Click += delegate {
            if (output.TextLength == 0) return;
            try { Clipboard.SetText(output.Text); copy.Text = "已复制"; }
            catch (System.Runtime.InteropServices.ExternalException) { output.Focus(); output.SelectAll(); }
        };
        FormClosing += delegate(object sender, FormClosingEventArgs e) { e.Cancel = !StopServer(); };
        LoadAdapters();
        var timer = new Timer { Interval = 150 };
        timer.Tick += delegate {
            if (server != null && server.HasExited) StopServer();
            DrainOutput();
        };
        FormClosed += delegate { timer.Dispose(); };
        timer.Start();
    }

    private static Label Caption(string text, Color color)
    {
        return new Label { Text = text, TextAlign = ContentAlignment.MiddleLeft, ForeColor = color };
    }

    private static NumericUpDown PortField(int value)
    {
        return new NumericUpDown { Minimum = 1, Maximum = 65535, Value = value };
    }

    private static Button MakeButton(string text, bool primary)
    {
        var button = new Button { Text = text, FlatStyle = FlatStyle.Flat,
            BackColor = primary ? Lime : Panel, ForeColor = primary ? Color.Black : Color.White };
        button.FlatAppearance.BorderSize = 0;
        button.EnabledChanged += delegate {
            button.BackColor = button.Enabled ? (primary ? Lime : Panel) : Color.FromArgb(119, 130, 150);
        };
        return button;
    }

    private static void Place(TableLayoutPanel grid, Control control, int column, int row, int span)
    {
        control.Dock = DockStyle.Fill;
        grid.Controls.Add(control, column, row);
        grid.SetColumnSpan(control, span);
    }

    private static bool PrivateAddress(IPAddress ip)
    {
        if (ip.AddressFamily != AddressFamily.InterNetwork) return false;
        byte[] b = ip.GetAddressBytes();
        return b[0] == 10 || (b[0] == 192 && b[1] == 168) ||
               (b[0] == 172 && b[1] >= 16 && b[1] <= 31);
    }

    private void LoadAdapters()
    {
        try
        {
            var addresses = from nic in NetworkInterface.GetAllNetworkInterfaces()
                            where nic.OperationalStatus == OperationalStatus.Up
                            let properties = nic.GetIPProperties()
                            from item in properties.UnicastAddresses
                            where PrivateAddress(item.Address)
                            orderby properties.GatewayAddresses.Count > 0 descending
                            select new { Address = item.Address.ToString(), Label = item.Address + "    " + nic.Name };
            adapters.DataSource = addresses.ToArray();
            output.Text = adapters.Items.Count == 0 ? "没有可用的内网 IPv4 地址。请检查网络后刷新网卡。" : "";
        }
        catch (NetworkInformationException e) { output.Text = e.Message; }
        UpdateButtons();
    }

    private void UpdateButtons()
    {
        bool idle = server == null;
        status.Text = idle ? "已停止" : "启动中";
        status.ForeColor = idle ? Muted : Lime;
        stop.Enabled = !idle;
        web.AutoCheck = web.TabStop = port.Enabled = adapters.Enabled = refresh.Enabled = idle;
        web.ForeColor = idle ? Color.White : Muted;
        start.Enabled = idle && adapters.SelectedValue != null;
        webPort.Enabled = idle && web.Checked;
        copy.Text = "复制信息";
    }

    private void StartServer()
    {
        if (server != null || adapters.SelectedValue == null) return;
        if (web.Checked && webPort.Value == port.Value)
        {
            output.Text = "网页端口与比赛端口必须不同。";
            return;
        }
        string args = "server.cjs --lan " + adapters.SelectedValue + " --port " + port.Value;
        if (web.Checked) args += " --web-port " + webPort.Value;
        var child = new Process {
            StartInfo = new ProcessStartInfo(Path.Combine(Application.StartupPath, "node.exe"), args) {
                WorkingDirectory = Application.StartupPath, UseShellExecute = false, CreateNoWindow = true,
                RedirectStandardOutput = true, RedirectStandardError = true,
                StandardOutputEncoding = Encoding.UTF8, StandardErrorEncoding = Encoding.UTF8
            }
        };
        child.OutputDataReceived += Receive;
        child.ErrorDataReceived += Receive;
        output.Clear();
        try
        {
            child.Start();
            server = child;
            UpdateButtons();
            child.BeginOutputReadLine();
            child.BeginErrorReadLine();
        }
        catch (Exception e)
        {
            if (server != null) StopServer();
            else child.Dispose();
            output.Text = "无法启动服务器。请完整解压服务端压缩包。" + Environment.NewLine + e.Message;
        }
    }

    private void Receive(object sender, DataReceivedEventArgs e)
    {
        if (e.Data != null) messages.Enqueue(e.Data);
    }

    private void DrainOutput()
    {
        string line;
        while (messages.TryDequeue(out line))
        {
            if (line.StartsWith("wss://")) status.Text = "运行中";
            output.AppendText(line + Environment.NewLine);
        }
    }

    private bool StopServer()
    {
        if (server == null) return true;
        try
        {
            try { if (!server.HasExited) server.Kill(); }
            catch (InvalidOperationException) { if (!server.HasExited) throw; }
            server.WaitForExit();
            DrainOutput();
            server.Dispose();
            server = null;
            UpdateButtons();
            return true;
        }
        catch (System.ComponentModel.Win32Exception e)
        {
            output.AppendText(e.Message + Environment.NewLine);
            return false;
        }
    }
}
