# development-workspace Specification

## Purpose

Give contributors a reproducible way to prepare the project, run local databases independently and preserve assessment materials across checkouts.

## Requirements

### Requirement: WS-01 Reproducible workspace installation

A clean checkout SHALL support a documented frozen installation that discovers both apps and all six shared packages.

#### Scenario: Install from a fresh checkout

- **GIVEN** the documented runtime and package manager with no preinstalled workspace dependencies
- **WHEN** a contributor follows the root README installation steps
- **THEN** the workspace lists api, web, contracts, services, repositories, db, eslint-config and typescript-config
- **AND** the tracked dependency lockfile remains unchanged

#### Scenario: Dependency specifications disagree with the lockfile

- **GIVEN** a package requests a dependency version absent from its locked resolution
- **WHEN** the frozen installation runs
- **THEN** installation fails and leaves the lockfile intact

### Requirement: WS-02 Independent local databases

The documented development and test database targets SHALL have distinct identities and storage and support independent startup and shutdown.

#### Scenario: Operate both databases together

- **GIVEN** a contributor has supplied the documented local settings for both targets
- **WHEN** both targets report ready and the contributor connects to each using its own settings
- **THEN** the returned database names identify development and test respectively
- **AND** stopping the test target leaves the development database reachable

#### Scenario: Test configuration is missing

- **GIVEN** only the development settings exist
- **WHEN** a contributor starts the test target using the documented command
- **THEN** the command fails visibly before connecting to or modifying the development database

### Requirement: WS-03 Private local configuration

Local settings and generated reports MUST stay out of routine version control operations. The repository SHALL supply safe examples for each application environment.

#### Scenario: Prepare the three application environments

- **GIVEN** a contributor follows the README for API development, API testing and the web application
- **WHEN** local settings and generated test output are present
- **THEN** source control ignores the local files and generated output while allowing all three example files to be tracked
- **AND** examples contain no usable secrets and the web example exposes only public settings

### Requirement: WS-04 Preserve native AI histories

Repository formatting and version control SHALL preserve the bytes of assessment-ready native exports under `prompts/`, including their original line endings.

#### Scenario: Format and check out a conversation export

- **GIVEN** Markdown and JSONL sample exports with distinct line endings under `prompts/` in a disposable checkout
- **WHEN** a contributor runs the documented formatter and round-trips the files through version control with automatic line-ending conversion enabled
- **THEN** each formatted, staged and checked-out file has the same byte digest as its original sample
- **AND** the files remain eligible for deliberate inclusion in the submission
