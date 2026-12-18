#import <Cocoa/Cocoa.h>
#import <WebKit/WebKit.h>
#import <dispatch/dispatch.h>

// Only the bundled page can call the bridge. Its native operations are deliberately
// small: save preferences, choose a file, or run the fixed command dispatcher.
typedef void (^Reply)(id, NSString *);

@interface Drift : NSObject <NSApplicationDelegate, WKScriptMessageHandlerWithReply, WKNavigationDelegate>
@property (strong) NSWindow *window;
@property (strong) WKWebView *web;
@property (strong) NSView *panel;
@property (strong) NSTextField *libraryStatus;
@property (strong) NSTextField *status;
@property (strong) NSButton *installButton;
@property BOOL running;
@property BOOL downloading;
@property NSUInteger downloadGeneration;
- (void)runHelper:(NSArray *)args reply:(Reply)reply;
@end

@implementation Drift

- (void)installMenus {
    NSMenu *bar = [NSMenu new];
    NSMenuItem *appItem = [bar addItemWithTitle:@"Drift" action:NULL keyEquivalent:@""];
    NSMenu *app = [[NSMenu alloc] initWithTitle:@"Drift"];
    [app addItemWithTitle:@"Hide Drift" action:@selector(hide:) keyEquivalent:@"h"];
    [app addItemWithTitle:@"Quit Drift" action:@selector(terminate:) keyEquivalent:@"q"];
    appItem.submenu = app;

    NSMenuItem *editItem = [bar addItemWithTitle:@"Edit" action:NULL keyEquivalent:@""];
    NSMenu *edit = [[NSMenu alloc] initWithTitle:@"Edit"];
    [edit addItemWithTitle:@"Undo" action:@selector(undo:) keyEquivalent:@"z"];
    [edit addItemWithTitle:@"Cut" action:@selector(cut:) keyEquivalent:@"x"];
    [edit addItemWithTitle:@"Copy" action:@selector(copy:) keyEquivalent:@"c"];
    [edit addItemWithTitle:@"Paste" action:@selector(paste:) keyEquivalent:@"v"];
    [edit addItemWithTitle:@"Select All" action:@selector(selectAll:) keyEquivalent:@"a"];
    editItem.submenu = edit;

    NSMenuItem *windowItem = [bar addItemWithTitle:@"Window" action:NULL keyEquivalent:@""];
    NSMenu *windowMenu = [[NSMenu alloc] initWithTitle:@"Window"];
    [windowMenu addItemWithTitle:@"Minimize" action:@selector(performMiniaturize:) keyEquivalent:@"m"];
    [windowMenu addItemWithTitle:@"Close" action:@selector(performClose:) keyEquivalent:@"w"];
    NSMenuItem *quick = [windowMenu addItemWithTitle:@"Quick Start" action:@selector(quickStart:) keyEquivalent:@"1"];
    quick.target = self;
    NSMenuItem *log = [windowMenu addItemWithTitle:@"Open Default Bottle Log" action:@selector(log:) keyEquivalent:@"l"];
    log.target = self;
    windowItem.submenu = windowMenu;
    [NSApplication sharedApplication].mainMenu = bar;
}

- (void)applicationDidFinishLaunching:(NSNotification *)notice {
    [self installMenus];
    NSRect frame = NSMakeRect(0, 0, 1100, 705);
    NSWindowStyleMask style = NSWindowStyleMaskTitled | NSWindowStyleMaskClosable |
                              NSWindowStyleMaskMiniaturizable | NSWindowStyleMaskResizable;
    self.window = [[NSWindow alloc] initWithContentRect:frame styleMask:style
                                                backing:NSBackingStoreBuffered defer:NO];
    self.window.releasedWhenClosed = NO;
    self.window.title = @"Drift";
    self.window.minSize = NSMakeSize(890, 605);
    self.window.appearance = [NSAppearance appearanceNamed:NSAppearanceNameDarkAqua];
    self.window.contentView = [[NSView alloc] initWithFrame:frame];
    [self.window center];
    [self.window setFrameAutosaveName:@"DriftMainWindow"];

    [self makeQuickStart];
    [self.window makeKeyAndOrderFront:nil];
    [[NSApplication sharedApplication] activateIgnoringOtherApps:YES];
    [self startLibrary:nil];
}

- (BOOL)applicationShouldTerminateAfterLastWindowClosed:(NSApplication *)sender {
    return YES;
}

- (NSTextField *)label:(NSString *)text frame:(NSRect)frame size:(double)size bold:(BOOL)bold {
    NSTextField *label = [NSTextField wrappingLabelWithString:text];
    label.frame = frame;
    label.font = bold ? [NSFont boldSystemFontOfSize:size] : [NSFont systemFontOfSize:size];
    label.textColor = bold ? [NSColor labelColor] : [NSColor secondaryLabelColor];
    [self.panel addSubview:label];
    return label;
}

- (NSButton *)button:(NSString *)title column:(NSInteger)col y:(double)y action:(SEL)action {
    NSButton *button = [NSButton buttonWithTitle:title target:self action:action];
    button.frame = NSMakeRect(162 * col, y, 154, 36);
    [self.panel addSubview:button];
    return button;
}

// A regular AppKit view is available from the first frame and requires no web process.
- (void)makeQuickStart {
    NSView *root = self.window.contentView;
    NSSize size = root.bounds.size;
    self.panel = [[NSView alloc] initWithFrame:NSMakeRect((size.width-640)/2, (size.height-510)/2, 640, 510)];
    self.panel.autoresizingMask = NSViewMinXMargin | NSViewMaxXMargin | NSViewMinYMargin | NSViewMaxYMargin;
    [root addSubview:self.panel];
    NSImageView *banner = [[NSImageView alloc] initWithFrame:NSMakeRect(0, 320, 640, 190)];
    NSURL *image = [[NSBundle mainBundle].resourceURL URLByAppendingPathComponent:@"lake.png"];
    banner.image = [[NSImage alloc] initWithContentsOfURL:image];
    banner.imageScaling = NSImageScaleProportionallyUpOrDown;
    [self.panel addSubview:banner];
    [self label:@"Drift   /   Quick Start" frame:NSMakeRect(2, 262, 635, 40) size:27 bold:YES];
    self.libraryStatus = [self label:@"Opening your library…" frame:NSMakeRect(3, 222, 632, 40) size:14 bold:NO];
    [self label:@"Windows apps & games   ·   Default bottle   ·   DXMT" frame:NSMakeRect(3, 185, 632, 24) size:15 bold:YES];
    self.installButton = [self button:@"Install Wine" column:0 y:142 action:@selector(install:)];
    [self button:@"Install Steam" column:1 y:142 action:@selector(steamSetup:)];
    [self button:@"Open Steam" column:2 y:142 action:@selector(steam:)];
    [self button:@"Run EXE or MSI…" column:3 y:142 action:@selector(openFile:)];
    [self button:@"Open C: Drive" column:0 y:101 action:@selector(drive:)];
    [self button:@"Uninstall Apps" column:1 y:101 action:@selector(uninstall:)];
    [self button:@"Checkup" column:2 y:101 action:@selector(checkup:)];
    [self button:@"Retry library" column:3 y:101 action:@selector(startLibrary:)];
    self.status = [self label:@"Install Wine (about 1.6 GB), then choose Run EXE or MSI. Steam is optional."
                         frame:NSMakeRect(3, 7, 634, 79) size:14 bold:NO];
    self.status.selectable = YES;
}

- (void)showQuickStart:(NSString *)reason {
    WKWebView *old = self.web;
    self.web = nil;
    old.navigationDelegate = nil;
    [old removeFromSuperview];
    self.panel.hidden = NO;
    self.window.title = @"Drift 1.3 — Quick Start";
    self.libraryStatus.stringValue = reason;
}

- (void)quickStart:(id)sender {
    [self showQuickStart:@"Use the buttons below to launch Windows apps, or choose Retry library for the full interface."];
}

- (void)startLibrary:(id)sender {
    if (self.running) return;
    [self showQuickStart:@"Opening your library…"];
    NSURL *page = [[NSBundle mainBundle].resourceURL URLByAppendingPathComponent:@"index.html"];
    NSError *error = nil;
    NSString *html = [[NSString alloc] initWithContentsOfURL:page encoding:NSUTF8StringEncoding error:&error];
    if (!html.length) {
        self.libraryStatus.stringValue = error.localizedDescription ?: @"The library file is empty. Re-extract the Drift ZIP.";
        return;
    }
    WKWebViewConfiguration *config = [WKWebViewConfiguration new];
    [config.userContentController addScriptMessageHandlerWithReply:self contentWorld:[WKContentWorld pageWorld] name:@"drift"];
    NSView *root = self.window.contentView;
    WKWebView *view = [[WKWebView alloc] initWithFrame:root.bounds configuration:config];
    view.autoresizingMask = NSViewWidthSizable | NSViewHeightSizable;
    view.navigationDelegate = self;
    view.hidden = YES;
    self.web = view;
    [root addSubview:view];
    // Send a single document with inline CSS, JS and artwork to WebKit.
    // No file URL navigation or subresource permissions are needed.
    [view loadHTMLString:html baseURL:nil];
    dispatch_after(dispatch_time(DISPATCH_TIME_NOW, 8 * NSEC_PER_SEC), dispatch_get_main_queue(), ^{
        if (self.web == view && view.hidden) {
            [self showQuickStart:@"The library did not start within 8 seconds. Quick Start can run Wine and Steam directly."];
        }
    });
}

- (void)webView:(WKWebView *)view decidePolicyForNavigationAction:(WKNavigationAction *)action
                        decisionHandler:(void (^)(WKNavigationActionPolicy))decisionHandler {
    NSString *url = action.request.URL.absoluteString;
    BOOL allowed = view == self.web && view.hidden && (!url.length || [url isEqualToString:@"about:blank"]);
    decisionHandler(allowed ? WKNavigationActionPolicyAllow : WKNavigationActionPolicyCancel);
    if (!allowed && view == self.web && view.hidden) {
        [self showQuickStart:@"WebKit could not open the bundled library. You can use Quick Start below."];
    }
}

- (void)webView:(WKWebView *)view didFailNavigation:(WKNavigation *)navigation withError:(NSError *)error {
    if (view == self.web) [self showQuickStart:error.localizedDescription];
}

- (void)webView:(WKWebView *)view didFailProvisionalNavigation:(WKNavigation *)navigation withError:(NSError *)error {
    if (view == self.web) [self showQuickStart:error.localizedDescription];
}

- (void)webViewWebContentProcessDidTerminate:(WKWebView *)view {
    if (view == self.web) [self showQuickStart:@"The library process stopped. Choose Retry library or continue here."];
}

- (void)tickDownload:(NSUInteger)generation {
    if (!self.downloading || self.downloadGeneration != generation) return;
    [self runHelper:@[@"progress", @"main", @"dxmt", @""] reply:^(NSString *value, NSString *issue) {
        if (!self.downloading || self.downloadGeneration != generation) return;
        if (issue) {
            self.status.stringValue = issue;
            return;
        }
        NSArray *lines = [value componentsSeparatedByString:@"\n"];
        if (lines.count >= 2) {
            if ([lines[0] isEqualToString:@"verify"]) self.status.stringValue = @"Verifying Wine…";
            else if ([lines[0] isEqualToString:@"extract"]) self.status.stringValue = @"Unpacking Wine and checking its signature…";
            else self.status.stringValue = [NSString stringWithFormat:@"Downloading Wine… %.0f MB received.", [lines[1] doubleValue] / 1000000.0];
        }
        dispatch_after(dispatch_time(DISPATCH_TIME_NOW, NSEC_PER_SEC), dispatch_get_main_queue(), ^{
            [self tickDownload:generation];
        });
    }];
}

- (void)quickCommand:(NSString *)op argument:(NSString *)arg {
    if (self.running) return;
    [self quickStart:nil];
    self.running = YES;
    self.downloading = [op isEqualToString:@"install"];
    self.status.stringValue = [op isEqualToString:@"checkup"] ? @"Checking the default bottle and Wine signature…" : @"Starting… Preparing a Windows drive can take a couple of minutes.";
    if (self.downloading) {
        self.status.stringValue = @"Connecting to the Wine release server…";
        self.installButton.title = @"Pause download";
        self.downloadGeneration++;
    }
    [self runHelper:@[op, @"main", @"dxmt", arg] reply:^(NSString *value, NSString *issue) {
        self.running = NO;
        self.downloading = NO;
        self.installButton.title = @"Install Wine";
        if (issue) self.status.stringValue = issue;
        else if ([op isEqualToString:@"install"]) self.status.stringValue = @"Wine is ready. Choose Install Steam or open a Windows app.";
        else if ([op isEqualToString:@"steamSetup"]) self.status.stringValue = @"Finish the installation in the Steam window, then sign in and choose your game.";
        else self.status.stringValue = value.length ? value : @"Done.";
    }];
    if (self.downloading) [self tickDownload:self.downloadGeneration];
}

- (void)install:(id)sender {
    if (self.downloading) {
        [self runHelper:@[@"cancel", @"main", @"dxmt", @""] reply:^(NSString *value, NSString *issue) {
            (void)value;
            if (issue) self.status.stringValue = issue;
        }];
    } else {
        [self quickCommand:@"install" argument:@""];
    }
}
- (void)steamSetup:(id)sender { [self quickCommand:@"steamSetup" argument:@""]; }
- (void)steam:(id)sender { [self quickCommand:@"steam" argument:@""]; }
- (void)drive:(id)sender { [self quickCommand:@"reveal" argument:@""]; }
- (void)uninstall:(id)sender { [self quickCommand:@"uninstall" argument:@""]; }
- (void)checkup:(id)sender { [self quickCommand:@"checkup" argument:@"summary"]; }
- (void)log:(id)sender {
    [self runHelper:@[@"logs", @"main", @"dxmt", @""] reply:^(NSString *value, NSString *issue) {
        (void)value;
        if (issue) {
            [self quickStart:nil];
            self.status.stringValue = issue;
        }
    }];
}

- (void)openFile:(id)sender {
    if (self.running) return;
    [self quickStart:nil];
    [self chooseFile:^(NSString *path, NSString *issue) {
        if (issue) self.status.stringValue = issue;
        else if (path.length) [self quickCommand:@"file" argument:path];
    }];
}

- (void)chooseFile:(Reply)reply {
    NSOpenPanel *panel = [NSOpenPanel openPanel];
    panel.message = @"Choose a Windows app, game or installer (.exe or .msi)";
    panel.canChooseDirectories = NO;
    panel.allowsMultipleSelection = NO;
    [panel beginSheetModalForWindow:self.window completionHandler:^(NSModalResponse result) {
        reply(result == NSModalResponseOK ? panel.URL.path : @"", nil);
    }];
}

- (void)userContentController:(WKUserContentController *)controller
      didReceiveScriptMessage:(WKScriptMessage *)message replyHandler:(Reply)reply {
    if (!self.web || message.webView != self.web || !message.frameInfo.isMainFrame ||
        ![message.body isKindOfClass:[NSArray class]]) {
        reply(nil, @"Only the local Drift window may send requests.");
        return;
    }
    NSArray *args = message.body;
    if (!args.count || args.count > 6) {
        reply(nil, @"Invalid request.");
        return;
    }
    for (id arg in args) {
        if (![arg isKindOfClass:[NSString class]]) {
            reply(nil, @"Expected a text argument.");
            return;
        }
    }
    NSString *op = args[0];
    if ([op isEqualToString:@"ready"]) {
        self.window.title = @"Drift 1.3";
        self.web.hidden = NO;
        self.panel.hidden = YES;
        reply(@"", nil);
        return;
    }
    if ([op isEqualToString:@"startupError"] && args.count == 2) {
        reply(@"", nil);
        [self showQuickStart:args[1]];
        return;
    }
    NSUserDefaults *prefs = [NSUserDefaults standardUserDefaults];
    if ([op isEqualToString:@"load"]) {
        reply([prefs stringForKey:@"library"] ?: @"", nil);
        return;
    }
    if ([op isEqualToString:@"save"] && args.count == 2) {
        [prefs setObject:args[1] forKey:@"library"];
        reply(@"", nil);
        return;
    }
    if ([op isEqualToString:@"choose"]) {

        [self chooseFile:reply];
        return;
    }
    [self runHelper:args reply:reply];
}

- (void)runHelper:(NSArray *)args reply:(Reply)reply {
    NSURL *runner = [[NSBundle mainBundle].resourceURL URLByAppendingPathComponent:@"engine.zsh"];
    dispatch_async(dispatch_get_global_queue(DISPATCH_QUEUE_PRIORITY_DEFAULT, 0), ^{
        @autoreleasepool {
            NSTask *task = [NSTask new];
            task.executableURL = [NSURL fileURLWithPath:@"/bin/zsh"];
            task.arguments = [@[@"-f", runner.path] arrayByAddingObjectsFromArray:args];
            NSPipe *pipe = [NSPipe pipe];
            task.standardOutput = pipe;
            task.standardError = pipe;
            task.standardInput = [NSFileHandle fileHandleWithNullDevice];
            NSError *issue = nil;
            NSString *problem = nil;
            NSString *value = nil;
            if ([task launchAndReturnError:&issue]) {
                NSData *data = [[pipe fileHandleForReading] readDataToEndOfFile];
                [task waitUntilExit];
                value = [[NSString alloc] initWithData:data encoding:NSUTF8StringEncoding];
                if (task.terminationStatus != 0 || !value) {
                    problem = value.length ? value : @"Drift could not complete the request.";
                }
            } else {
                problem = issue.localizedDescription ?: @"Could not start Drift’s helper.";
            }
            dispatch_async(dispatch_get_main_queue(), ^{
                reply(problem ? nil : value, problem);
            });
        }
    });
}
@end

#include "Trash.h"

int main(int argc, const char *argv[]) {
    if (argc >= 2 && strcmp(argv[1], "--trash-drift-item") == 0) {
        @autoreleasepool { return argc == 5 ? driftTrash(argv[2], argv[3], argv[4]) : 1; }
    }
    @autoreleasepool {
        NSApplication *app = [NSApplication sharedApplication];
        [app setActivationPolicy:NSApplicationActivationPolicyRegular];
        __attribute__((objc_precise_lifetime)) Drift *delegate = [Drift new];
        app.delegate = delegate;
        [app run];
    }
    return 0;
}
