// ignore: unused_import
import 'package:intl/intl.dart' as intl;
import 'app_localizations.dart';

// ignore_for_file: type=lint

/// The translations for English (`en`).
class AppLocalizationsEn extends AppLocalizations {
  AppLocalizationsEn([String locale = 'en']) : super(locale);

  @override
  String get loginTitle => 'Login';

  @override
  String get emailLabel => 'Email';

  @override
  String get passwordLabel => 'Password';

  @override
  String get loginButton => 'Log in';

  @override
  String get googleButton => 'Continue with Google';

  @override
  String get emailInputLabel => 'Email';

  @override
  String get passwordInputLabel => 'Password';

  @override
  String get loginButtonLabel => 'Log in';

  @override
  String get googleLoginLabel => 'Log in with Google';

  @override
  String get serverAddressInputLabel => 'Server address';

  @override
  String get saveServerAddressLabel => 'Save server address';

  @override
  String get homeTitle => 'Home';

  @override
  String get serverAddressLabel => 'Server URL';

  @override
  String get saveButton => 'Save';

  @override
  String get serverAddressTitle => 'Server address';

  @override
  String get invalidCredentials => 'Invalid email or password';

  @override
  String get googleFailed => 'Google sign-in failed';

  @override
  String get emailTaken =>
      'This email already has an account: sign in with your password';

  @override
  String get workflowsTitle => 'Workflows';

  @override
  String get unnamedWorkflow => 'Workflow';

  @override
  String get noRunHistory => 'No run history yet';

  @override
  String get loadRunsError => 'Could not load the run history';

  @override
  String get loadWorkflowsError => 'Could not load your workflows';

  @override
  String get retryButton => 'Retry';

  @override
  String runStatus(String status) {
    String _temp0 = intl.Intl.selectLogic(status, {
      'succeeded': 'Succeeded',
      'failed': 'Failed',
      'running': 'Running',
      'suspended': 'Suspended',
      'rejected': 'Rejected',
      'other': 'Unknown',
    });
    return '$_temp0';
  }

  @override
  String get runDetailTitle => 'Run details';

  @override
  String stepStatus(String status) {
    String _temp0 = intl.Intl.selectLogic(status, {
      'succeeded': 'Succeeded',
      'failed': 'Failed',
      'running': 'Running',
      'retrying': 'Retrying',
      'suspended': 'Waiting for review',
      'other': 'Unknown',
    });
    return '$_temp0';
  }

  @override
  String stepAttempts(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count attempts',
      one: '1 attempt',
    );
    return '$_temp0';
  }

  @override
  String toggleWorkflowLabel(String name) {
    return 'Enable $name';
  }
}
