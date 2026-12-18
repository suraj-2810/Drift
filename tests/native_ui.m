// Test-only application delegate. Compiled into a temporary bundle on a
// hosted Mac. Exercise the actual Cocoa window, embedded page and zsh bridge.
#define main drift_launcher_main
#include "../Source/Drift.m"
#undef main

@interface LibrarySmokeTest : Drift
@end
@implementation LibrarySmokeTest
- (void)applicationDidFinishLaunching:(NSNotification *)notice {
    [super applicationDidFinishLaunching:notice];
    dispatch_after(dispatch_time(DISPATCH_TIME_NOW, 25 * NSEC_PER_SEC), dispatch_get_main_queue(), ^{
        fprintf(stderr, "Native UI test timed out.\n");
        exit(1);
    });
    [self checkScreen:0];
}

- (void)checkScreen:(NSUInteger)step {
    dispatch_after(dispatch_time(DISPATCH_TIME_NOW, NSEC_PER_SEC / 5), dispatch_get_main_queue(), ^{
        if (!self.web) {
            fprintf(stderr, "Quick Start fallback: %s\n", self.libraryStatus.stringValue.UTF8String);
            exit(1);
        }
        if (self.web.hidden) { [self checkScreen:step]; return; }
        NSArray *scripts = @[
            @"!!document.querySelector('#view .hero') && !!document.querySelector('#search') && (document.querySelector('#nav [data-act=storage]').click(), true)",
            @"!!document.querySelector('.meter .diskBar') && !!document.querySelector('[data-kind=drive]') && (document.querySelector('#nav [data-act=checkup]').click(), true)",
            @"!!document.querySelector('.results .setting') && document.querySelector('.results').textContent.includes('Windows drive') && !document.querySelector('dialog').open"
        ];
        [self.web evaluateJavaScript:scripts[step] completionHandler:^(id result, NSError *error) {
            if (error) {
                fprintf(stderr, "WebKit check failed: %s\n", error.localizedDescription.UTF8String);
                exit(1);
            }
            NSUInteger next = step + ([result boolValue] ? 1 : 0);
            if (next < scripts.count) { [self checkScreen:next]; return; }
            puts("Native Cocoa window, Library, Storage and Checkup passed.");
            exit(0);
        }];
    });
}
@end

int main(void) {
    @autoreleasepool {
        if (!getenv("GITHUB_ACTIONS")) return 2;
        NSApplication *app = [NSApplication sharedApplication];
        [app setActivationPolicy:NSApplicationActivationPolicyRegular];
        __attribute__((objc_precise_lifetime)) LibrarySmokeTest *delegate = [LibrarySmokeTest new];
        app.delegate = delegate;
        [app run];
    }
    return 1;
}
