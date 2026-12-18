#import <Cocoa/Cocoa.h>
#import <WebKit/WebKit.h>
#import <dispatch/dispatch.h>

// Only the bundled page can call the bridge. Its native operations are deliberately
// small: save preferences, choose a file, or run the fixed command dispatcher.
typedef void (^Reply)(id, NSString *);

@interface Drift : NSObject <NSApplicationDelegate, WKScriptMessageHandlerWithReply, WKNavigationDelegate>
@property (strong) NSWindow *window;
@property (strong) WKWebView *web;
@property (strong) NSURL *page;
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
    [self.window center];
    [self.window setFrameAutosaveName:@"DriftMainWindow"];

    WKWebViewConfiguration *config = [WKWebViewConfiguration new];
    [config.userContentController addScriptMessageHandlerWithReply:self
                                                    contentWorld:[WKContentWorld pageWorld] name:@"drift"];
    self.web = [[WKWebView alloc] initWithFrame:frame configuration:config];
    self.web.navigationDelegate = self;
    self.window.contentView = self.web;
    NSURL *resources = [NSBundle mainBundle].resourceURL;
    self.page = [resources URLByAppendingPathComponent:@"index.html"];
    [self.web loadFileURL:self.page allowingReadAccessToURL:resources];
    [self.window makeKeyAndOrderFront:nil];
    [[NSApplication sharedApplication] activateIgnoringOtherApps:YES];
}

- (BOOL)applicationShouldTerminateAfterLastWindowClosed:(NSApplication *)sender {
    return YES;
}

- (void)webView:(WKWebView *)view decidePolicyForNavigationAction:(WKNavigationAction *)action
                        decisionHandler:(void (^)(WKNavigationActionPolicy))decisionHandler {
    BOOL allowed = [action.request.URL isEqual:self.page];
    decisionHandler(allowed ? WKNavigationActionPolicyAllow : WKNavigationActionPolicyCancel);
}

- (void)webViewWebContentProcessDidTerminate:(WKWebView *)webView {
    [webView reload];
}

- (void)userContentController:(WKUserContentController *)controller
      didReceiveScriptMessage:(WKScriptMessage *)message replyHandler:(Reply)reply {
    if (!message.frameInfo.isMainFrame || ![message.webView.URL isEqual:self.page] ||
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
        NSOpenPanel *panel = [NSOpenPanel openPanel];
        panel.message = @"Choose a Windows game or installer (.exe or .msi)";
        panel.canChooseDirectories = NO;
        panel.allowsMultipleSelection = NO;
        [panel beginSheetModalForWindow:self.window completionHandler:^(NSModalResponse result) {
            reply(result == NSModalResponseOK ? panel.URL.path : @"", nil);
        }];
        return;
    }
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

int main(void) {
    @autoreleasepool {
        NSApplication *app = [NSApplication sharedApplication];
        [app setActivationPolicy:NSApplicationActivationPolicyRegular];
        __attribute__((objc_precise_lifetime)) Drift *delegate = [Drift new];
        app.delegate = delegate;
        [app run];
    }
    return 0;
}
